#!/usr/bin/env python3
"""Check the built Xilume artifact, using only the Python standard library.

Checks local HTML/CSS references, literal JS links, IDs, JSON-LD syntax and
Product snippet essentials, manifest resources, the sitemap, bilingual SEO
links, the numbers of tools and arms in the text, and the files _redirects and _headers.
Does not execute JS, contact external sites, or validate product facts, full
Google rich-result eligibility, downloads or visual layout.
Usage: python scripts/check-site.py [PATH_TO_SITE]
"""
import html
import argparse
from html import unescape
from html.parser import HTMLParser
import json
from pathlib import Path, PurePosixPath
import re
import sys
from urllib.parse import unquote, urljoin, urlsplit
import xml.etree.ElementTree as ET

from site_files import ROOT_FILES, SITE_DIRS, published

ORIGIN = "https://xilume.co"
CSS_URL = re.compile(r"url\(\s*(['\"]?)(.*?)\1\s*\)", re.I)
CSS_IMPORT = re.compile(r"@import\s+['\"]([^'\"]+)['\"]", re.I)
# A site address inside quotes or after ${...} in a JavaScript template, also without its first slash
# (root + "toolplace/arms/"), and a full address anywhere in a text.
WRITTEN_ADDRESS = re.compile(r"""(?:["'`}](?:(?:https?:)?//xilume\.co)?|https?://xilume\.co)(/[^"'`\s<>\\]*|[\w-]+/[^"'`\s<>\\]*)""")
WRITTEN_IN = {".html", ".js", ".mjs", ".json", ".csv", ".txt", ".md", ".svg", ".webmanifest"}
# Limits of Cloudflare Pages: developers.cloudflare.com/pages/configuration/redirects/ (read 2026-12-22)
MAX_STATIC, MAX_DYNAMIC, MAX_LINE = 2000, 100, 1000
# The same for _headers: developers.cloudflare.com/pages/configuration/headers/ (read 2026-12-31)
MAX_HEADER_RULES, MAX_HEADER_LINE = 100, 2000
COUNTS = ("tools", "soon", "planned", "arms", "makers", "supported", "plated", "asked", "unsupported", "holes", "patterns", "supported-makers", "cobots", "supported-cobots")


class Page(HTMLParser):
    def __init__(self, path, source):
        super().__init__(convert_charrefs=True)
        self.path = path
        self.references = []
        self.ids = set()
        self.canonicals = []
        self.alternates = {}
        self.robots = ""
        self.lang = ""
        self.normal = False
        self.json_blocks = []
        self.json_text = None
        self.style_text = None
        self.counts = []
        self.counting = None
        self.feed(source)

    def reference(self, value):
        self.references.append((value, self.getpos()[0]))

    def css(self, source):
        for match in CSS_URL.finditer(source):
            self.reference(match.group(2))
        for match in CSS_IMPORT.finditer(source):
            self.reference(match.group(1))

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if tag == "a" and attrs.get("name"):
            self.ids.add(attrs["name"])
        if tag == "html":
            self.lang = attrs.get("lang", "").lower()
        if tag == "header" and "site-header" in attrs.get("class", "").split():
            self.normal = True
        for attr in ("href", "src", "poster", "data-src", "data-glb", "data-turn", "data-example", "action", "formaction"):
            if attrs.get(attr):
                self.reference(attrs[attr])
        if attrs.get("srcset") and not attrs["srcset"].startswith("data:"):
            for candidate in attrs["srcset"].split(","):
                if candidate.strip():
                    self.reference(candidate.strip().split()[0])
        if attrs.get("style"):
            self.css(attrs["style"])
        if tag == "input" and attrs.get("name") == "_next" and attrs.get("value"):
            self.reference(attrs["value"])  # where the form service sends the visitor back to
        if tag == "link":
            relations = attrs.get("rel", "").lower().split()
            if "canonical" in relations:
                self.canonicals.append(attrs.get("href", ""))
            if "alternate" in relations and "hreflang" in attrs:
                self.alternates[attrs["hreflang"].lower()] = attrs.get("href", "")
        if tag == "meta":
            if attrs.get("name", "").lower() == "robots":
                self.robots = attrs.get("content", "").lower()
            if attrs.get("property", "").lower() in {"og:image", "og:url"} or attrs.get("name") == "twitter:image":
                self.reference(attrs.get("content", ""))
            if attrs.get("http-equiv", "").lower() == "refresh":
                match = re.search(r"url\s*=\s*(.*)", attrs.get("content", ""), re.I)
                if match:
                    self.reference(match.group(1).strip(" '\""))
        if tag == "script" and attrs.get("type", "").lower() == "application/ld+json":
            self.json_text = ""
        if tag == "style":
            self.style_text = ""
        if "data-catalog-count" in attrs:
            if self.counting is not None:
                self.counts.append(self.counting)
            self.counting = [attrs["data-catalog-count"], ""]

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        self.handle_endtag(tag)

    def handle_data(self, data):
        if self.json_text is not None:
            self.json_text += data
        if self.style_text is not None:
            self.style_text += data
        if self.counting is not None:
            self.counting[1] += data

    def handle_endtag(self, tag):
        if self.counting is not None:
            self.counts.append(self.counting)
            self.counting = None
        if tag == "script" and self.json_text is not None:
            self.json_blocks.append(self.json_text)
            self.json_text = None
        if tag == "style" and self.style_text is not None:
            self.css(self.style_text)
            self.style_text = None


def route(path):
    value = "/" + path.as_posix()
    return value[:-10] if value.endswith("index.html") else value


def addresses(name):
    """Every address under which Pages answers for one file, slash and extension forms included."""
    path = "/" + name
    if path.endswith("/index.html"):
        folder = path[:-len("index.html")]
        return {path, path[:-len(".html")], folder, folder.rstrip("/") or "/"}
    if path.endswith(".html"):
        return {path, path[:-len(".html")], path[:-len(".html")] + "/"}
    return {path}


def read_redirects(source):
    """Return the rules of a _redirects file as (pattern, source, target, line), and what is wrong with it.

    Cloudflare skips a line it does not understand without failing the
    deployment, so every such line is an error here. The house rules are
    narrower: only 301, and only fixed targets on this site.
    """
    rules, errors, dynamic = [], [], 0
    for number, line in enumerate(source.splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        where = f"_redirects:{number}"
        parts = line.split()
        if len(line) > MAX_LINE:
            errors.append(f"{where}: longer than {MAX_LINE} characters")
            continue
        if len(parts) != 3 or parts[2] != "301":
            errors.append(f"{where}: write source, target and 301")
            continue
        old, new = parts[:2]
        if not re.fullmatch(r"/(?!/)[^?#:]*", old) or old.count("*") > 1:
            errors.append(f"{where}: the source is a path on this site with at most one *, without ? # or :")
            continue
        if not re.fullmatch(r"/(?!/)[^*:]*", new):
            errors.append(f"{where}: the target is one fixed address on this site, without * or :")
            continue
        if re.search(r"/index$|\.html$", re.split(r"[?#]", new)[0]):
            # Cloudflare skips a rule from .../ or .../* to an index page as a loop, and sends every .html address on once more.
            errors.append(f"{where}: the target is the address of the page as visitors see it, without index.html or .html")
            continue
        first = next((rule for rule in rules if rule[0].fullmatch(old)), None)
        if first:
            errors.append(f"{where}: never applies, line {first[3]} ({first[1]}) already takes {old}")
            continue
        if "*" in old:
            dynamic += 1
        elif dynamic:
            errors.append(f"{where}: rules without * stand before those with *")
        rules.append((re.compile(".*".join(re.escape(part) for part in old.split("*"))), old, new, number))
    if len(rules) - dynamic > MAX_STATIC or dynamic > MAX_DYNAMIC:
        errors.append(f"_redirects: at most {MAX_STATIC} rules without * and {MAX_DYNAMIC} with *")
    for _, old, new, number in rules:
        # Once the folder is gone Pages no longer adds or drops the last slash: the other form would be a 404.
        path = old[:-1] if old.endswith("/*") else old
        other = path[:-1] if path.endswith("/") else path + "/"
        if other and "*" not in other and "." not in path.rsplit("/", 1)[1]:
            leads = moved(rules, other)
            if leads is None or leads != new and "*" not in old:
                errors.append(f"_redirects:{number}: {other} must lead to {new} as well, it " + (f"leads to {leads}" if leads else "has no rule"))
    return rules, errors


def moved(rules, path):
    """The new address of a path, or None when no rule takes it. The first rule wins, as at Cloudflare."""
    return next((new for pattern, _, new, _ in rules if pattern.fullmatch(path)), None)


def read_headers(source):
    """Return the rules of a _headers file as [(pattern, address, {name in small letters: value}, line)], and what is wrong with it.
    :name in an address stands for one part of it, * for any number of them."""
    rules, errors = [], []
    for number, line in enumerate(source.splitlines(), 1):
        text, where = line.strip(), f"_headers:{number}"
        if not text or text.startswith("#"):
            continue
        if len(line) > MAX_HEADER_LINE:
            errors.append(f"{where}: longer than {MAX_HEADER_LINE} characters")
        elif not line[0].isspace():
            if re.fullmatch(r"/(?!/)[^\s?#]*", text) and text.count("*") < 2:
                pattern = re.sub(r"\\\*|:[A-Za-z]\w*", lambda m: ".*" if m.group() == r"\*" else "[^/]+", re.escape(text))
                rules.append((re.compile(pattern), text, {}, number))
            else:
                errors.append(f"{where}: an address begins with /, with at most one * and without ? and #")
        elif not rules:
            errors.append(f"{where}: no address stands above it")
        elif not re.fullmatch(r"[A-Za-z][\w-]*:\s*\S.*", text):
            errors.append(f"{where}: write the name of the header, a colon and its value")
        else:
            name, value = text.split(":", 1)
            if name.lower() in rules[-1][2]:
                errors.append(f"{where}: {name} stands twice under {rules[-1][1]}, and the host would send both values as one")
            rules[-1][2][name.lower()] = value.strip()
    errors += [f"_headers:{number}: {address} has no header under it" for _, address, headers, number in rules if not headers]
    if len(rules) > MAX_HEADER_RULES:
        errors.append(f"_headers: at most {MAX_HEADER_RULES} addresses")
    return rules, errors


def readable(root, files):
    """A skill file is there to be read. A host sends .md with a type that some browsers offer as a download, so _headers calls it plain text.
    One rule says so and no second one: the host joins the values of two rules with a comma, and no browser knows that type.
    A rule for an address that no longer exists is an error too: it would stay for ever."""
    if "_headers" not in files:
        return []          # said already: it is one of ROOT_FILES
    rules, errors = read_headers((root / "_headers").read_text(encoding="utf-8"))
    for name in sorted(files):
        if PurePosixPath(name).suffix.lower() == ".md":
            sent = [headers["content-type"] for pattern, _, headers, _ in rules if pattern.fullmatch("/" + name) and "content-type" in headers]
            if sent != ["text/plain; charset=utf-8"]:
                errors.append(f"{name}: _headers does not send it as text/plain; charset=utf-8 but as {', '.join(sent) or 'the host likes'}, so a browser may download it instead of showing it")
    errors += [f"_headers:{number}: no file has the address {address}" for pattern, address, _, number in rules
               if not any(pattern.fullmatch(form) for name in files for form in addresses(name))]
    return errors


def catalogue_counts(root, files):
    """The numbers a page may state with data-catalog-count, from the public data files."""
    counts, errors = {}, []
    for name, expected, key in (("toolplace/catalog.json", "toolplace-catalog/2", "tools"),
                                ("toolplace/arms/arms.json", "toolplace-arms/2", "arms")):
        if name not in files:
            errors.append(f"{name}: missing, the numbers on the pages come from it")
            continue
        data = json.loads((root / name).read_text(encoding="utf-8"))
        if data.get("format") != expected:
            errors.append(f"{name}: format is {data.get('format')}, expected {expected}")
            continue
        rows = data.get(key)
        if not isinstance(rows, list) or not rows:
            errors.append(f"{name}: no list of {key}")
            continue
        counts[key] = len(rows)
        if key == "tools":
            for status in ("soon", "planned"):
                counts[status] = sum(row.get("status") == status for row in rows)
        else:
            for name, fits in (("supported", "yes"), ("plated", "plate"), ("asked", "ask"), ("unsupported", "no")):
                counts[name] = sum(row.get("basalt") == fits for row in rows)
            holes = [(row["pcd_mm"], row["holes"], row["thread"]) for row in rows if row.get("pcd_mm") and row.get("holes") and row.get("thread")]
            counts.update(holes=len(holes), patterns=len(set(holes)))
            # supported-…: only the arms that Basalt supports. cobots: the collaborative arms, kind "cobot"
            for first, some in (("", rows), ("supported-", [row for row in rows if row.get("basalt") == "yes"])):
                counts[first + "cobots"] = sum(row.get("kind") == "cobot" for row in some)
                counts[first + "makers"] = len({row.get("maker") for row in some})
    return counts, errors


def fetched(root, files):
    """The data that scripts load while a visitor chooses an arm. No page names these files, so a missing one is seen by nobody else."""
    errors = [f"{name}: missing, the library of robot arms loads it"
              for name in ("toolplace/arms/list.json", "toolplace/arms/table.en.json", "toolplace/arms/table.zh.json") if name not in files]
    script = root / "toolplace/base.js"
    number = re.search(r"\bDRAWERS = (\d+)", script.read_text(encoding="utf-8")) if script.is_file() else None
    if not number:
        return errors + ["toolplace/base.js: DRAWERS, the number of files with the data of the arms, is not there"]
    gone = [f"{n}.json" for n in range(int(number.group(1))) if f"toolplace/base/arms/{n}.json" not in files]
    if gone:
        errors.append(f"toolplace/base/arms/: {', '.join(gone[:5])}{' and more' if len(gone) > 5 else ''} missing, the page of the base loads the data of an arm from there")
    return errors


def named_by_scripts(root, files):
    """The pictures that scripts name, each with the file that names it, and what is wrong with the lists they come from.
    A page shows only the picture it starts with. So before a picture is called unused, it has to be looked up here too.

    toolif/index.html       data-pic="*-night": the script puts the chosen tool, data-tool of a tab, where the * is
    network.js              TOOLS and ARMS of the figure about integrations, each by day and by night
    toolplace/toolplace.js  the small cover of every tool in the cart, except the tools in data-nocover
    the two homepages       every picture that stands in the page for its script: the stills of the rooms, the pictures of the poster; and for each room
                            of data-rooms the picture behind the robot, which stage/rooms.mjs loads
    every script            addresses under /images/ that are written out
    """
    def text(name):
        return (root / name).read_text(encoding="utf-8") if name in files else ""

    named = {}                                                                          # file: who names it
    for page in ("toolif/index.html", "zh-cn/toolif/index.html"):
        tools = re.findall(r'role="tab"[^>]*\bdata-tool="([\w-]+)"', text(page))
        for picture in re.findall(r'\bdata-pic="([^"]+)"', text(page)):
            named.update((f"images/toolplace/{picture.replace('*', tool)}.webp", page) for tool in tools)
    errors, figure = [], text("network.js")
    for kind, lead, pattern in (("mini", r"\bTOOLS = \[([^\]]*)\]", r"'([\w-]+)'"), ("arm", r"\bARMS = \[(.*?)\];", r"\['([\w-]+)'")):
        found = re.search(lead, figure)
        if figure and not found:
            errors.append(f"network.js: the list of its pictures {kind}-*.webp is not there")
        for name in re.findall(pattern, found.group(1)) if found else ():
            named.update((f"images/toolplace/{kind}-{name}-{mode}.webp", "network.js") for mode in ("day", "night"))
    try:
        tools = json.loads(text("toolplace/catalog.json") or "{}").get("tools") or []
    except json.JSONDecodeError:
        tools = []
    bare = set(" ".join(re.findall(r'\bdata-nocover="([^"]*)"', text("toolplace/index.html"))).split())
    named.update((f"images/toolplace/tools/{tool['id']}-s.webp", "toolplace/toolplace.js") for tool in tools if tool.get("id") and tool["id"] not in bare)
    for page in ("index.html", "zh-cn/index.html"):
        named.update((address, page) for address in re.findall(r"/(images/[\w./-]+\.\w+)", text(page)))
        rooms = re.search(r"\bdata-rooms='([^']*)'", text(page))
        named.update((f"images/stage/{room['id']}.webp", "stage/rooms.mjs") for room in (json.loads(html.unescape(rooms.group(1))) if rooms else ()))
    for script in files:
        if script.endswith((".js", ".mjs")) and not script.startswith("vendor/"):
            named.update((address, script) for address in re.findall(r"""['"`]/(images/[\w./-]+\.\w+)(?:\?[\w=.-]*)?['"`]""", text(script)))
    return named, errors


def drawn(root, files):
    """A picture that only a script names is missed by the visitor who presses the button, and by nobody else."""
    named, errors = named_by_scripts(root, files)
    return errors + [f"{who}: {name} is missing" for name, who in sorted(named.items()) if name not in files]


def json_nodes(value):
    """Include nested JSON-LD nodes, @graph entries and top-level arrays."""
    if isinstance(value, dict):
        yield value
        for child in value.values():
            yield from json_nodes(child)
    elif isinstance(value, list):
        for child in value:
            yield from json_nodes(child)


def has_schema_type(node, expected):
    types = node.get("@type", [])
    if isinstance(types, str):
        types = [types]
    return isinstance(types, list) and any(
        value in {expected, f"https://schema.org/{expected}", f"http://schema.org/{expected}"}
        for value in types if isinstance(value, str)
    )


def product_snippet_errors(value):
    """Catch missing snippet inputs, not a substitute for Google's test.

    Inquiry-only pages should use WebPage/BreadcrumbList until real public
    offer or review data is available. Never synthesize prices or ratings.
    """
    errors = []
    for node in json_nodes(value):
        if not has_schema_type(node, "Product"):
            continue
        if not isinstance(node.get("name"), str) or not node["name"].strip():
            errors.append("Product requires a nonempty name")
        if not any(node.get(key) for key in ("offers", "review", "aggregateRating")):
            errors.append("Product requires offers, review or aggregateRating for product snippets")
        offers = node.get("offers", [])
        for offer in offers if isinstance(offers, list) else [offers]:
            if not isinstance(offer, dict):
                errors.append("Product offers must be an Offer or AggregateOffer object")
                continue
            specification = offer.get("priceSpecification", {})
            if not isinstance(specification, dict):
                specification = {}
            field = "lowPrice" if has_schema_type(offer, "AggregateOffer") else "price"
            price = offer.get(field, specification.get("price"))
            if isinstance(price, bool) or not re.fullmatch(r"\d+(?:\.\d+)?", str(price)):
                errors.append(f"Product offer requires a nonnegative numeric {field}")
            currency = offer.get("priceCurrency", specification.get("priceCurrency", ""))
            if not isinstance(currency, str) or not re.fullmatch(r"[A-Z]{3}", currency):
                errors.append("Product offer requires a three-letter priceCurrency")
    return errors


def check(root):
    errors = []
    references = 0
    pages = {}
    files = set()
    if not root.is_dir():
        return [f"Site directory does not exist: {root}"], ""
    for path in root.rglob("*"):
        relative = PurePosixPath(path.relative_to(root).as_posix())
        if path.is_symlink() or (hasattr(path, "is_junction") and path.is_junction()):
            errors.append(f"{relative}: symbolic links/junctions are not allowed")
            continue
        if not published(relative):
            errors.append(f"{relative}: outside the publication allowlist")
        if path.is_file():
            files.add(relative.as_posix())
            if path.suffix.lower() == ".html":
                pages[relative.as_posix()] = Page(relative, path.read_text(encoding="utf-8"))
    for name in ROOT_FILES:
        if name not in files:
            errors.append(f"{name}: required publication file is missing")
    for name in SITE_DIRS:
        if not (root / name).is_dir():
            errors.append(f"{name}/: required publication directory is missing")

    rules = []
    if "_redirects" in files:
        rules, problems = read_redirects((root / "_redirects").read_text(encoding="utf-8"))
        errors.extend(problems)
        for name in sorted(files):
            hidden = next((rule for rule in rules if any(rule[0].fullmatch(address) for address in addresses(name))), None)
            if hidden:
                errors.append(f"_redirects:{hidden[3]}: {name} still exists, but {hidden[1]} leads to {hidden[2]}; delete the file or the rule")
    told = set()

    def old_address(source, value, path, line):
        """Report a use of an address that moved, once per file and value."""
        target = moved(rules, path)
        if target is None:
            return False
        if (source, value) not in told:
            told.add((source, value))
            errors.append(f"{source}:{line}: {value} has moved, use {target}")
        return True

    def reference(source, url, line=1):
        nonlocal references
        value = unescape(url.strip())
        if not value or value == "#" or "${" in value:
            return
        resolved = urlsplit(urljoin(ORIGIN + route(PurePosixPath(source)), value))
        if resolved.scheme not in {"http", "https"} or resolved.netloc != "xilume.co":
            return
        references += 1
        relative = unquote(resolved.path).lstrip("/")
        if resolved.path.endswith("/"):
            relative += "index.html"
        if old_address(source, value, unquote(resolved.path), line):
            return
        # Compare POSIX spelling, even on Windows, so case-only path mistakes fail.
        if relative not in files:
            errors.append(f"{source}:{line}: missing local target {value}")
        elif resolved.fragment and relative in pages:
            anchor = unquote(resolved.fragment)
            if anchor not in pages[relative].ids:
                errors.append(f"{source}:{line}: missing anchor {value}")

    for _, _, new, line in rules:
        reference("_redirects", new, line)
    for name, page in pages.items():
        for value, line in page.references:
            reference(name, value, line)
        for block in page.json_blocks:
            try:
                data = json.loads(block)
            except json.JSONDecodeError as error:
                errors.append(f"{name}: invalid JSON-LD: {error}")
            else:
                errors.extend(f"{name}: {error}" for error in product_snippet_errors(data))
    # Numbers of tools and arms are typed by hand on pages outside ToolPlace.
    counts, problems = catalogue_counts(root, files)
    errors.extend(problems + fetched(root, files) + drawn(root, files) + readable(root, files))
    for name, page in pages.items():
        for what, shown in page.counts:
            shown = shown.strip()
            if what not in COUNTS:
                errors.append(f"{name}: data-catalog-count is one of {', '.join(COUNTS)}, not {what}")
            elif what in counts and shown not in (str(counts[what]), f"{counts[what]:,}"):
                errors.append(f"{name}: says {shown} {what}, the public data has {counts[what]}")
    for name in sorted(files) if rules else ():
        # Also addresses the reference check does not see: data attributes, JSON, texts, addresses put together in scripts.
        if PurePosixPath(name).suffix.lower() in WRITTEN_IN:
            source = (root / name).read_text(encoding="utf-8", errors="replace")
            for match in WRITTEN_ADDRESS.finditer(source):
                path = unquote(re.split(r"[?#]", match.group(1))[0])
                old_address(name, match.group(0).lstrip("\"'`}"), path if path.startswith("/") else "/" + path,
                            source.count("\n", 0, match.start()) + 1)
    for name in sorted(files):
        suffix = PurePosixPath(name).suffix.lower()
        if suffix not in {".css", ".js", ".mjs"}:
            continue
        source = (root / name).read_text(encoding="utf-8")
        if suffix == ".css":
            for match in CSS_URL.finditer(source):
                reference(name, match.group(2), source.count("\n", 0, match.start()) + 1)
            for match in CSS_IMPORT.finditer(source):
                reference(name, match.group(1), source.count("\n", 0, match.start()) + 1)
        else:
            # Modules a script loads, workers included. Comments may show an example, so they are blanked out, lines kept.
            code = re.sub(r"/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group()), source, flags=re.S)
            for match in re.finditer(r"""(?:\bfrom\s*|\bimport\s*\(?\s*|\bnew URL\(\s*)['"](\.{0,2}/[^'"]+\.m?js)['"]""", code):
                reference(name, match.group(1), code.count("\n", 0, match.start()) + 1)
            # Current scripts have literal HTML href/src attributes. Interpolated
            # links need browser tests and are deliberately not guessed here.
            for match in re.finditer(r"(?:href|src)\s*=\s*['\"]([^'\"]+)['\"]", source):
                if not re.search(r"[(\[]", match.group(1)):  # a regular expression that looks for src="…", no address
                    reference(name, match.group(1), source.count("\n", 0, match.start()) + 1)
            if name == "finder.js":
                # Finder resolves these catalog paths against either locale root.
                for match in re.finditer(r'"href"\s*:\s*"([^"$]+)"', source):
                    for prefix in ("/", "/zh-cn/"):
                        reference(name, prefix + match.group(1))

    if "CNAME" in files and (root / "CNAME").read_text(encoding="utf-8").strip() != "xilume.co":
        errors.append("CNAME: expected xilume.co")
    if "site.webmanifest" in files:
        manifest = json.loads((root / "site.webmanifest").read_text(encoding="utf-8"))
        reference("site.webmanifest", manifest.get("start_url", ""))
        for icon in manifest.get("icons", []):
            reference("site.webmanifest", icon.get("src", ""))
    protected = ("index.html", "about/index.html", "zh-cn/index.html", "zh-cn/about/index.html")
    for name in protected:
        page = pages.get(name)
        tokens = {token.strip() for token in page.robots.split(",")} if page else set()
        if tokens != {"index", "follow", "max-image-preview:none"}:
            errors.append(f"{name}: preserve index, follow, max-image-preview:none")

    content = {ORIGIN + route(page.path): page for page in pages.values()
               if page.normal and "noindex" not in page.robots}
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9", "x": "http://www.w3.org/1999/xhtml"}
    listed = set()
    if "sitemap.xml" in files:
        sitemap = ET.parse(root / "sitemap.xml")
        for entry in sitemap.findall("s:url", ns):
            location = entry.findtext("s:loc", default="", namespaces=ns)
            reference("sitemap.xml", location)
            if location in listed:
                errors.append(f"sitemap.xml: duplicate URL {location}")
            listed.add(location)
            page = content.get(location)
            if not page:
                errors.append(f"sitemap.xml: URL is not an indexable content page: {location}")
                continue
            sitemap_alternates = {link.get("hreflang", "").lower(): link.get("href", "")
                                  for link in entry.findall("x:link", ns)}
            if sitemap_alternates != page.alternates:
                errors.append(f"{page.path}: sitemap and HTML hreflang links differ")
    for url in sorted(content.keys() - listed):
        errors.append(f"sitemap.xml: missing content page {url}")
    for url, page in content.items():
        if page.canonicals != [url]:
            errors.append(f"{page.path}: expected one self canonical {url}")
        if page.lang not in {"en", "zh-cn"} or page.alternates.get(page.lang) != url:
            errors.append(f"{page.path}: missing self hreflang for document language")
        if page.alternates.get("x-default") != page.alternates.get("en"):
            errors.append(f"{page.path}: x-default should point to the English page")
        for language, target in page.alternates.items():
            alternate = content.get(target)
            if alternate is None or alternate.alternates != page.alternates:
                errors.append(f"{page.path}: nonreciprocal {language} hreflang: {target}")
    return errors, f"{len(files)} files, {len(pages)} HTML pages, {len(content)} indexable pages, {references} local references"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", nargs="?", type=Path, default=Path(__file__).resolve().parents[1] / "_site")
    args = parser.parse_args()
    try:
        errors, summary = check(args.site.resolve())
    except (OSError, ValueError, ET.ParseError) as error:
        errors, summary = [str(error)], ""
    if errors:
        for error in sorted(set(errors)):
            print(f"ERROR: {error}", file=sys.stderr)
        print(f"Site check failed ({len(set(errors))} issues). {summary}", file=sys.stderr)
        return 1
    print(f"Site check passed: {summary}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
