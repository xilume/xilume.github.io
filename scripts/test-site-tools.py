#!/usr/bin/env python3
"""Regression tests for publication safety, failure detection and UTF-8 sync.

All writes use temporary siblings of the repository; website sources stay intact.
Run with: python scripts/test-site-tools.py
"""
import contextlib
from decimal import Decimal
import importlib.util
import io
import json
import locale
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from site_files import ROOT_FILES, SITE_DIRS

ROOT = Path(__file__).resolve().parents[1]


def load(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), ROOT / "scripts" / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


builder = load("build-site")
checker = load("check-site")


class PublicationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temporary = tempfile.TemporaryDirectory(prefix=".xilume-tool-tests-", dir=ROOT.parent)
        cls.scratch = Path(cls.temporary.name).resolve()
        cls.site = cls.scratch / "published"
        with contextlib.redirect_stdout(io.StringIO()):
            builder.build(cls.site)

    @classmethod
    def tearDownClass(cls):
        cls.temporary.cleanup()

    def test_current_site_passes(self):
        errors, _ = checker.check(self.site)
        self.assertEqual(errors, [])

    def test_product_snippet_missing_inputs_are_detected(self):
        for kind in ("Product", ["Product"], "https://schema.org/Product"):
            for empty in ({}, {"offers": {}}, {"offers": [], "review": None}):
                with self.subTest(kind=kind, empty=empty):
                    product = {"@type": kind, "name": "Fixture", **empty}
                    self.assertTrue(checker.product_snippet_errors({"@graph": [product]}))
        self.assertEqual(checker.product_snippet_errors({"@type": "WebPage", "name": "Inquiry"}), [])
        self.assertTrue(checker.product_snippet_errors({"@type": "Product", "review": {"@type": "Review"}}))

    def test_product_offer_price_and_currency(self):
        product = {"@type": "Product", "name": "Fixture"}
        for price in ("69.99", "199.00", 0, 69.99):
            offer = {"@type": "Offer", "price": price, "priceCurrency": "USD"}
            self.assertEqual(checker.product_snippet_errors({**product, "offers": offer}), [])
        for price in (None, "", "Request pricing", "US$199", "NaN", -1, True):
            with self.subTest(price=price):
                offer = {"@type": "Offer", "price": price, "priceCurrency": "USD"}
                self.assertTrue(checker.product_snippet_errors({**product, "offers": [offer]}))
        self.assertTrue(checker.product_snippet_errors({**product, "offers": {"price": "199"}}))
        self.assertTrue(checker.product_snippet_errors({**product, "offers": "Request pricing"}))
        specification = {"@type": "Offer", "priceSpecification": {"price": 199, "priceCurrency": "USD"}}
        self.assertEqual(checker.product_snippet_errors({**product, "offers": specification}), [])
        aggregate = {"@type": "AggregateOffer", "lowPrice": "199", "priceCurrency": "USD"}
        self.assertEqual(checker.product_snippet_errors({**product, "offers": aggregate}), [])
        for key in ("review", "aggregateRating"):
            self.assertEqual(checker.product_snippet_errors({**product, key: {"@type": "Fixture"}}), [])

    def test_public_prices_match_product_offers_in_both_languages(self):
        for prefix in ("", "zh-cn/"):
            for slug in ("8hub", "mini-pcie-dual-can-fd"):
                path = self.site / f"{prefix}products/{slug}/index.html"
                with self.subTest(path=path.relative_to(self.site)):
                    source = path.read_text(encoding="utf-8")
                    page = checker.Page(path, source)
                    products = [node for block in page.json_blocks
                                for node in checker.json_nodes(json.loads(block))
                                if checker.has_schema_type(node, "Product")]
                    self.assertEqual(len(products), 1)
                    offer = products[0]["offers"]
                    visible = re.search(r'class="product-commerce-price"[^>]*>(.*?)</div>', source, re.S).group(1)
                    visible = re.sub(r"<[^>]+>", "", visible).strip()
                    self.assertTrue(visible.startswith("US$"))
                    self.assertEqual(offer["priceCurrency"], "USD")
                    self.assertEqual(Decimal(offer["price"]), Decimal(visible[3:]))
                    self.assertEqual(offer["url"], page.canonicals[0])

    def test_inquiry_pages_use_webpage_and_keep_breadcrumbs(self):
        for prefix in ("", "zh-cn/"):
            path = self.site / f"{prefix}products/8hub-embedded/index.html"
            page = checker.Page(path, path.read_text(encoding="utf-8"))
            nodes = [node for block in page.json_blocks
                     for node in checker.json_nodes(json.loads(block))]
            self.assertFalse(any(checker.has_schema_type(node, "Product") for node in nodes))
            webpages = [node for node in nodes if checker.has_schema_type(node, "WebPage")]
            breadcrumbs = [node for node in nodes if checker.has_schema_type(node, "BreadcrumbList")]
            self.assertEqual(len(webpages), 1)
            self.assertEqual(len(breadcrumbs), 1)
            self.assertEqual(webpages[0]["url"], page.canonicals[0])
            self.assertEqual(webpages[0]["breadcrumb"]["@id"], breadcrumbs[0]["@id"])
            self.assertEqual(len(breadcrumbs[0]["itemListElement"]), 4)

    def test_missing_file_is_detected(self):
        path = self.site / "styles.css"
        original = path.read_bytes()
        try:
            path.unlink()
            errors, _ = checker.check(self.site)
            self.assertTrue(any("missing local target" in error and "styles.css" in error for error in errors))
        finally:
            path.write_bytes(original)

    def test_broken_link_and_anchor_are_detected(self):
        path = self.site / "index.html"
        original = path.read_bytes()
        try:
            path.write_text(original.decode("utf-8") + '<a href="/missing-page/">Test</a><a href="/#missing-anchor">Test</a>', encoding="utf-8")
            errors, _ = checker.check(self.site)
            self.assertTrue(any("missing local target /missing-page/" in error for error in errors))
            self.assertTrue(any("missing anchor /#missing-anchor" in error for error in errors))
        finally:
            path.write_bytes(original)

    def test_missing_pictures_that_only_scripts_name_are_detected(self):
        """24 of them were deleted once because no page names them: the ToolIF page and the home page then showed broken pictures."""
        gone = {"images/toolplace/knife-night.webp": "toolif/index.html", "images/toolplace/attach-glue-night.webp": "toolif/index.html",
                "images/toolplace/mini-turner-day.webp": "network.js", "images/toolplace/arm-scara-night.webp": "network.js",
                "images/toolplace/tools/screwdriver-s.webp": "toolplace/toolplace.js", "images/basalt/basalt-side-day-160.webp": "toolplace/toolplace.js"}
        with self.changed(dict.fromkeys(gone)):
            errors, _ = checker.check(self.site)
        for name, who in gone.items():
            with self.subTest(name=name):
                self.assertTrue(any(error.endswith(f"{who}: {name} is missing") for error in errors), errors[:8])
        with self.changed({"network.js": "var TOOL = [];"}):
            errors = checker.drawn(self.site, {"network.js"})
        self.assertEqual(errors, [f"network.js: the list of its pictures {kind}-*.webp is not there" for kind in ("mini", "arm")])

    @contextlib.contextmanager
    def changed(self, files):
        """Write files into the built site, or delete those given as None, and put everything back afterwards."""
        before = {name: (self.site / name).read_bytes() if (self.site / name).is_file() else None for name in files}

        def put(name, data):
            path = self.site / name
            if data is None:
                path.unlink(missing_ok=True)
            else:
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(data if isinstance(data, bytes) else data.encode("utf-8"))
        try:
            for name, data in files.items():
                put(name, data)
            yield
        finally:
            for name, data in before.items():
                put(name, data)

    def with_added(self, name, text):
        return {name: (self.site / name).read_text(encoding="utf-8") + text}

    def test_numbers_of_tools_and_arms_follow_the_public_data(self):
        data = {"toolplace/catalog.json": json.dumps({"format": "toolplace-catalog/2", "tools": [
                    {"status": "soon"}, {"status": "planned"}, {"status": "planned"}, {"status": "available"}]}),
                "toolplace/arms/arms.json": json.dumps({"format": "toolplace-arms/2", "arms": [
                    {"maker": "A" if n < 700 else "C", "kind": "cobot" if n < 700 else "industrial", "basalt": "yes", "pcd_mm": 50, "holes": 4, "thread": "M6"} for n in range(1200)] + [
                    {"maker": "B", "kind": "cobot", "basalt": "ask", "pcd_mm": 31.5, "holes": 4, "thread": None}, {"maker": "B", "kind": "industrial", "basalt": "no", "pcd_mm": 27, "holes": 6, "thread": "M3"},
                    {"maker": "B", "kind": "cobot", "basalt": "plate", "pcd_mm": 27, "holes": 6, "thread": "M3"}]})}
        right = {"tools": "4", "soon": "1", "planned": "2", "arms": "1,203", "makers": "3", "supported": "1200", "plated": "1", "asked": "1", "unsupported": "1",
                 "holes": "1,202", "patterns": "2", "supported-makers": "2", "cobots": "702", "supported-cobots": "700"}
        self.assertEqual(sorted(right), sorted(checker.COUNTS))
        cases = [(what, shown, wrong) for what, number in right.items() for shown, wrong in ((number, False), ("99", True), (number + ",", True), ("", True))]
        names = ("index.html", "zh-cn/index.html")
        # Every case stands in one version of both pages, so the whole site is read once: a message names its page, the number and what it counts.
        # Only the numbers of this test: the pages themselves state those of the real data.
        added = "".join(f'<b data-catalog-count="{what}">{shown}</b>' for what, shown, _ in cases) + '<b data-catalog-count="visitors">6</b>'
        pages = {name: (self.site / name).read_text(encoding="utf-8").replace("data-catalog-count", "data-was-count") + added for name in names}
        with self.changed({**data, **pages}):
            errors, _ = checker.check(self.site)
        for name in names:
            for what, shown, wrong in cases:
                with self.subTest(page=name, what=what, shown=shown):
                    self.assertEqual(any(error.startswith(f"{name}: says {shown} {what}") for error in errors), wrong)
            self.assertTrue(any(error.startswith(f"{name}: data-catalog-count is one of") for error in errors))
        with self.changed({"toolplace/catalog.json": '{"format": "toolplace-catalog/1", "tools": []}', "toolplace/arms/arms.json": None}):
            errors, _ = checker.check(self.site)
        self.assertTrue(any("toolplace/catalog.json: format is toolplace-catalog/1" in error for error in errors))
        self.assertTrue(any("toolplace/arms/arms.json: missing" in error for error in errors))
        with self.changed({**data, "toolplace/catalog.json": '{"format": "toolplace-catalog/2"}'}):
            errors, _ = checker.check(self.site)
        self.assertIn("toolplace/catalog.json: no list of tools", errors)
        page = checker.Page(Path("x"), '<p data-catalog-count="tools">4 <b data-catalog-count="soon">1</b></p><b data-catalog-count>7</b>')
        self.assertEqual(page.counts, [["tools", "4 "], ["soon", "1"], [None, "7"]])

    def test_the_sync_writes_every_number_that_the_check_expects(self):
        """Two scripts count: one writes the numbers into the pages, the other checks them. Both know every name."""
        source, data = self.scratch / "numbers", ("toolplace/catalog.json", "toolplace/arms/arms.json")
        for origin, name in ((ROOT, "scripts/sync-site-chrome.py"), *((self.site, name) for name in data)):
            (source / name).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(origin / name, source / name)
        page = source / "index.html"
        page.write_text((self.site / "index.html").read_text(encoding="utf-8") + "".join(f'<b data-catalog-count="{what}">0</b>' for what in checker.COUNTS), encoding="utf-8")
        done = subprocess.run([sys.executable, "-X", "utf8", str(source / "scripts/sync-site-chrome.py")], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(done.returncode, 0, done.stderr)
        right, errors = checker.catalogue_counts(self.site, set(data))
        self.assertEqual(errors, [])
        self.assertEqual(checker.Page(page, page.read_text(encoding="utf-8")).counts[-len(checker.COUNTS):], [[what, str(right[what])] for what in checker.COUNTS])

    def test_header_lines_cloudflare_would_skip_are_detected(self):
        rules, errors = checker.read_headers("# comment\n\n/toolplace/:tool/SKILL.md\n  Content-Type: text/plain; charset=utf-8\n  # why\n  X-Name: a: b\n/files/*\n\tCache-Control: no-store\n")
        self.assertEqual(([(address, headers) for _, address, headers, _ in rules], errors),
                         ([("/toolplace/:tool/SKILL.md", {"content-type": "text/plain; charset=utf-8", "x-name": "a: b"}), ("/files/*", {"cache-control": "no-store"})], []))
        for rule, yes, no in ((0, ("/toolplace/a/SKILL.md",), ("/toolplace/SKILL.md", "/toolplace/a/b/SKILL.md", "/zh-cn/toolplace/a/SKILL.md", "/toolplace/a/SKILLxmd")), (1, ("/files/", "/files/a/b"), ("/files", "/a/files/b"))):
            self.assertEqual([path for path in yes + no if rules[rule][0].fullmatch(path)], list(yes))
        for lines, message in (("  A: b", "no address stands above it"), ("/a", "has no header under it"), ("/a\n/b\n  A: b", "/a has no header under it"), ("/a\n  A b", "a colon and its value"), ("/a\n  A:", "a colon and its value"), ("/a\n  A: b\n  a: c", "a stands twice under /a"),
                               ("a\n  A: b", "begins with /"), ("//example.com/a\n  A: b", "begins with /"), ("/*/a/*\n  A: b", "at most one *"), ("/a?b=1\n  A: b", "without ? and #"), ("/a#b\n  A: b", "without ? and #"),
                               (f"/a\n  A: {'b' * 2000}", "longer than 2000"), ("\n".join(f"/{n}\n  A: b" for n in range(101)), "at most 100 addresses")):
            with self.subTest(lines=lines[:60]):
                self.assertTrue(any(message in error for error in checker.read_headers(lines)[1]))

    def test_a_skill_file_is_sent_as_text(self):
        """Whoever opens the link sees the text. With the type a host gives to .md, some browsers offer a download. The host joins the values of two rules
        with a comma, so a second rule with a type is an error, whatever it says and wherever it stands."""
        folder = self.scratch / "headers"
        folder.mkdir()
        good, name = "/toolplace/:tool/SKILL.md\n  Content-Type: text/plain; charset=utf-8\n", "toolplace/zz/SKILL.md"
        for lines, files, wrong in ((good, {name}, []), ("", {"index.html"}, []), ("", {name}, [f"{name}: _headers does not send it"]), (good.replace("plain", "markdown"), {name}, [f"{name}: _headers does not send it"]),
                                    (good, {name, "toolplace/zz.md"}, ["toolplace/zz.md: _headers does not send it"]), (good + "/gone/*\n  A: b\n", {name}, ["_headers:3: no file has the address /gone/*"]), (good, {"index.html"}, ["_headers:1: no file has"]),
                                    (good + "/toolplace/*\n  Content-Type: text/plain; charset=utf-8\n", {name}, [f"{name}: _headers does not send it as text/plain; charset=utf-8 but as text/plain; charset=utf-8, text/plain; charset=utf-8"]),
                                    ("/toolplace/*\n  content-type: text/html\n" + good, {name}, [f"{name}: _headers does not send it"]), (good + "/toolplace/*\n  X-Name: a\n", {name}, [])):
            with self.subTest(lines=lines, files=sorted(files)):
                (folder / "_headers").write_text(lines, encoding="utf-8")
                errors = checker.readable(folder, {"_headers", *files})
                self.assertEqual([error[:len(start)] for error, start in zip(errors, wrong)], wrong)
                self.assertEqual(len(errors), len(wrong), errors)

    def test_old_addresses_lead_to_the_new_ones_in_both_languages(self):
        rules, errors = checker.read_redirects((ROOT / "_redirects").read_text(encoding="utf-8"))
        self.assertEqual(errors, [])
        for prefix in ("", "/zh-cn"):
            for old, new in (("briefs", ""), ("briefs/", ""), ("briefs/index.html", ""), ("briefs/gripper/", ""),
                             ("request", "arms/"), ("request/", "arms/"), ("request/index.html", "arms/"),
                             ("request/sent", "order/sent/"), ("request/sent/", "order/sent/")):
                self.assertEqual(checker.moved(rules, f"{prefix}/toolplace/{old}"), f"{prefix}/toolplace/{new}")
            for kept in ("", "arms/", "order/", "order/sent/", "publish/", "publish/sent/", "briefs-2026/", "request.js"):
                self.assertIsNone(checker.moved(rules, f"{prefix}/toolplace/{kept}"), kept)
        for _, old, new, _ in rules:
            if not old.startswith("/zh-cn/"):
                self.assertIn(("/zh-cn" + old, "/zh-cn" + new), [(o, n) for _, o, n, _ in rules], "both languages move together")

    def test_redirect_lines_cloudflare_would_skip_are_detected(self):
        good = "# comment\n\n/old /new/#part 301\n/old/* /new/#part 301\n"
        rules, errors = checker.read_redirects(good)
        self.assertEqual((len(rules), errors), (2, []))
        self.assertEqual(checker.moved(rules, "/old/a/b"), "/new/#part")
        self.assertIsNone(checker.moved(rules, "/older"))
        self.assertEqual(checker.read_redirects("/old.json /new.json 301")[1], [], "a file has no second form")
        for line, message in (("/old /new/", "source, target and 301"), ("/old /new/ 302", "source, target and 301"),
                              ("/old /new/ 301 # why", "source, target and 301"), ("old /new/ 301", "source is a path"),
                              ("https://xilume.co/old /new/ 301", "source is a path"), ("/old?a=1 /new/ 301", "source is a path"),
                              ("/*/old/* /new/ 301", "source is a path"), ("/old/:name /new/ 301", "source is a path"),
                              ("/old/* /new/:splat 301", "one fixed address"), ("/old https://example.com/ 301", "one fixed address"),
                              ("/old //example.com/ 301", "one fixed address"), ("/a/* /new/ 301\n/old /new/ 301", "stand before"),
                              ("/old /new/ 301\n/old /other/ 301", "never applies"), (f"/{'o' * 1000} /new/ 301", "longer than"),
                              ("/old/* /new/ 301\n/old/sent/* /other/ 301", "never applies, line 1"),
                              ("/old/* /index.html 301", "without index.html"), ("/old/ /new/index 301", "without index.html"),
                              ("/old /new.html#part 301", "without index.html"),
                              ("/old/ /new/ 301", "/old must lead to /new/ as well"), ("/old /new/ 301", "/old/ must lead to /new/ as well"),
                              ("/old/* /new/ 301", "/old must lead to /new/ as well"), ("/old /new/ 301\n/old/ /other/ 301", "it leads to /other/"),
                              ("\n".join(f"/{n}/* /new/ 301" for n in range(101)), "at most")):
            with self.subTest(line=line[:60]):
                _, errors = checker.read_redirects(line)
                self.assertTrue(any(message in error for error in errors), errors)

    def test_redirects_to_nowhere_and_over_pages_are_detected(self):
        lines = "/gone-1 /missing-page/ 301\n/gone-2 /about/#missing-anchor 301\n/gone-3 /gone-4 301\n/gone-4 /about/ 301\n/about /contact/ 301\n/round-1/ /round-2/ 301\n/round-2/ /round-1/ 301\n/products/* /shop/ 301\n/self/* /self/ 301\n"
        with self.changed({"_redirects": lines}):
            errors, _ = checker.check(self.site)
        for expected in ("_redirects:1: missing local target /missing-page/", "_redirects:2: missing anchor /about/#missing-anchor",
                         "_redirects:3: /gone-4 has moved, use /about/", "_redirects:5: about/index.html still exists",
                         "_redirects:6: /round-2/ has moved, use /round-1/", "_redirects:7: /round-1/ has moved, use /round-2/",
                         "_redirects:8: products/basalt/index.html still exists", "_redirects:9: /self/ has moved, use /self/"):
            self.assertTrue(any(error.startswith(expected) for error in errors), expected)
        with self.changed({"_redirects": None}):
            errors, _ = checker.check(self.site)
        self.assertIn("_redirects: required publication file is missing", errors)

    def test_links_to_old_addresses_are_detected(self):
        with self.changed({"_redirects": "/old /about/ 301\n/old/* /about/ 301\n",
                           **self.with_added("about/index.html", '\n<a href="/old/">a</a><a href="../old/?a=1#b">b</a><a href=/old>c</a><p data-page="/old/x/"></p>'
                                                                 '<input name="_next" value="https://xilume.co/old/sent/"><input name="_next" value="https://xilume.co/missing-page/">'
                                                                 '<form action="/missing-form/"></form><form action="/#missing-field"></form>'
                                                                 '<input name="_autoresponse" value="See http://xilume.co/old/mail/ again">'),
                           **self.with_added("site.js", '\n// `${root}/old/?tool=${slug}` and "/older/" and root + "old/plain/"'),
                           "toolplace/fixture.csv": "page\r\nhttps://xilume.co/old/table\r\n",
                           "toolplace/fixture.json": '{"page": "https://xilume.co/old/#gripper"}'}):
            errors, _ = checker.check(self.site)
        found = [error for error in errors if " has moved, use /about/" in error]
        for source, value in (("about/index.html", "/old/"), ("about/index.html", "../old/?a=1#b"), ("about/index.html", "/old"),
                              ("about/index.html", "/old/x/"), ("about/index.html", "https://xilume.co/old/sent/"),
                              ("about/index.html", "http://xilume.co/old/mail/"), ("site.js", "old/plain/"), ("toolplace/fixture.csv", "https://xilume.co/old/table"),
                              ("site.js", "/old/?tool=${slug}"), ("toolplace/fixture.json", "https://xilume.co/old/#gripper")):
            self.assertEqual(sum(error.startswith(source) and f": {value} has moved" in error for error in found), 1, value)
        self.assertFalse(any("/older/" in error for error in found))
        for expected in ("missing local target https://xilume.co/missing-page/", "missing local target /missing-form/", "missing anchor /#missing-field"):
            self.assertTrue(any(expected in error for error in errors), expected)

    def test_sitemap_takes_new_pages_in_and_drops_removed_ones(self):
        source = self.scratch / "sitemap-fixture"
        (source / "scripts").mkdir(parents=True)
        for name in ("build-sitemap.py", "site_files.py"):
            shutil.copy2(ROOT / "scripts" / name, source / "scripts" / name)

        def page(address, robots="index, follow"):
            path = source / address.strip("/") / "index.html"
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(f'<html lang="en"><head><meta name="robots" content="{robots}"><link rel="canonical" href="https://xilume.co{address}">'
                            f'<link rel="alternate" hreflang="en" href="https://xilume.co{address}"></head><body><header class="site-header"></header></body></html>', encoding="utf-8")
        page("/about/")
        page("/toolplace/order/")
        page("/toolplace/order/sent/", "noindex")
        entry = "<url><loc>https://xilume.co{}</loc><lastmod>2026-01-02</lastmod><changefreq>weekly</changefreq><priority>0.4</priority></url>"
        (source / "sitemap.xml").write_text('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + entry.format("/about/") + entry.format("/toolplace/briefs/") + "</urlset>", encoding="utf-8")
        run = subprocess.run([sys.executable, str(source / "scripts/build-sitemap.py"), "2026-12-22"], capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stderr)
        self.assertIn("2 pages: 1 new, 1 removed", run.stdout)
        text = (source / "sitemap.xml").read_text(encoding="utf-8")
        self.assertEqual(re.findall(r"<loc>https://xilume\.co(.*?)</loc>\s*.*\s*<lastmod>(.*?)</lastmod>", text),
                         [("/about/", "2026-01-02"), ("/toolplace/order/", "2026-12-22")])
        self.assertIn("<priority>0.4</priority>", text)

    def test_robots_policy_and_unexpected_file_are_detected(self):
        page = self.site / "index.html"
        original = page.read_bytes()
        unexpected = self.site / "AGENTS.md"
        try:
            page.write_text(original.decode("utf-8").replace("max-image-preview:none", "max-image-preview:large"), encoding="utf-8")
            unexpected.write_text("local maintenance fixture", encoding="utf-8")
            errors, _ = checker.check(self.site)
            self.assertTrue(any("preserve index, follow" in error for error in errors))
            self.assertTrue(any("AGENTS.md: outside" in error for error in errors))
            self.assertTrue(any("AGENTS.md: _headers does not send" in error for error in errors))
        finally:
            page.write_bytes(original)
            unexpected.unlink()

    def test_builder_excludes_nested_maintenance_and_guards_output(self):
        source = self.scratch / "source-fixture"
        source.mkdir()
        for name in ROOT_FILES:
            (source / name).write_text("fixture", encoding="utf-8")
        for name in SITE_DIRS:
            (source / name).mkdir()
        keep = source / "products" / "public.html"
        keep.write_text("public fixture", encoding="utf-8")
        forbidden = ("AGENTS.md", "README.md", "docs/status.md", "scripts/local.py",
                     "products/AGENTS.md", "products/docs/status.md",
                     "products/Xilume_Website_Codex_Handoff/private.txt", "images/.env")
        for name in forbidden:
            path = source / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("maintenance fixture", encoding="utf-8")
        output = source / "_site"
        with patch.object(builder, "ROOT", source), contextlib.redirect_stdout(io.StringIO()):
            builder.build(output)
            self.assertTrue((output / "products/public.html").is_file())
            for name in forbidden:
                self.assertFalse((output / name).exists(), name)
            for unsafe in (source, source.parent, source / "products", self.site):
                with self.assertRaises(ValueError):
                    builder.build(unsafe)
            sentinel = output / "stale.html"
            sentinel.write_text("stale fixture", encoding="utf-8")
            builder.build(output)
            self.assertFalse(sentinel.exists())
            (source / "site.js").unlink()
            with self.assertRaisesRegex(ValueError, "complete the checkout"):
                builder.build(output)
            self.assertTrue((output / "site.js").exists(), "failed preflight must preserve the previous build")

    def test_sync_utf8_write_idempotence_and_protected_robots(self):
        source = self.scratch / "sync-fixture"
        (source / "scripts").mkdir(parents=True)
        shutil.copy2(ROOT / "scripts/sync-site-chrome.py", source / "scripts/sync-site-chrome.py")
        for page in self.site.rglob("*.html"):
            destination = source / page.relative_to(self.site)
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(page, destination)
        protected = ("index.html", "about/index.html", "zh-cn/index.html", "zh-cn/about/index.html")
        robots = {name: re.search(r'<meta name="robots"[^>]*>', (source / name).read_text(encoding="utf-8")).group() for name in protected}
        changed_page = source / "zh-cn/index.html"
        changed_page.write_text(changed_page.read_text(encoding="utf-8").replace('aria-label="熙联迈首页"', 'aria-label="Test old label"'), encoding="utf-8")
        skipped = source / "_site/index.html"
        skipped.parent.mkdir()
        skipped.write_bytes(changed_page.read_bytes())
        skipped_before = skipped.read_bytes()
        env = dict(os.environ, PYTHONUTF8="0")
        command = [sys.executable, "-X", "utf8=0", str(source / "scripts/sync-site-chrome.py")]
        first = subprocess.run(command, env=env, capture_output=True)
        self.assertEqual(first.returncode, 0, first.stderr)
        self.assertIn('aria-label="熙联迈首页"', changed_page.read_text(encoding="utf-8"))
        self.assertNotIn("Test old label", changed_page.read_text(encoding="utf-8"))
        after = {page.relative_to(source).as_posix(): page.read_bytes() for page in source.rglob("*.html")}
        second = subprocess.run(command, env=env, capture_output=True)
        self.assertEqual(second.returncode, 0, second.stderr)
        self.assertIn(b"Synchronized 0 pages", second.stdout)
        self.assertEqual(after, {page.relative_to(source).as_posix(): page.read_bytes() for page in source.rglob("*.html")})
        self.assertEqual(skipped.read_bytes(), skipped_before)
        for name in protected:
            self.assertIn(robots[name], (source / name).read_text(encoding="utf-8"))

    def test_header_footer_and_version_are_the_current_ones(self):
        """A page from an older branch, or a forgotten run of the script, would keep an old menu and old styles."""
        source = self.scratch / "sync-current"
        for page in self.site.rglob("*"):
            if page.suffix == ".html" or page.relative_to(self.site).as_posix() in ("toolplace/catalog.json", "toolplace/arms/arms.json"):
                destination = source / page.relative_to(self.site)
                destination.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(page, destination)
        (source / "scripts").mkdir()
        shutil.copy2(ROOT / "scripts/sync-site-chrome.py", source / "scripts/sync-site-chrome.py")
        done = subprocess.run([sys.executable, "-X", "utf8", str(source / "scripts/sync-site-chrome.py")], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertIn("Synchronized 0 pages", done.stdout, "run scripts/sync-site-chrome.py and commit what it writes")


if __name__ == "__main__":
    print(f"Python {sys.version.split()[0]}; locale encoding {locale.getencoding()}; sync subprocess forces utf8_mode=0")
    unittest.main(verbosity=2)
