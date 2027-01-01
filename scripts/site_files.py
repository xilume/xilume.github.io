"""The existing Pages publication allowlist, shared by build and verification."""

ROOT_FILES = """
index.html 404.html xl.css xl-pages.css home.css xl-legacy.css styles.css site-refinement.css company-applications.css zh-cn.css
finder.js chip-selector.js home.js network.js site.js favicon.svg favicon.ico
xilume-icon-96.png xilume-icon-180.png xilume-icon-192.png xilume-icon-512.png
site.webmanifest brand-mark-48.png brand-mark-96.png brand-mark-180.png
brand-mark-192.png brand-mark-512.png .nojekyll CNAME robots.txt sitemap.xml _redirects _headers
google9b5d5cd94eca340c.html
""".split()

SITE_DIRS = """
products images media fonts contact about documentation downloads chip-selector
applications solutions zh-cn shop toolif toolplace integration stage vendor
""".split()


def excluded(path):
    """Keep local maintenance material out even inside a public directory."""
    if path.as_posix().removeprefix("zh-cn/").split("/")[:2] == ["toolplace", "kit"]:
        return True  # every part of the shop in every state, for the people who build it: scripts/build-toolplace.py kit
    for part in path.parts:
        name = part.lower()
        if name in {"agents.md", "agents.override.md", "readme.md", "docs", "scripts",
                    "work", "outputs", "node_modules", "__pycache__", "_site", "design.marker"}:
            return True
        if name.startswith(".") and path.as_posix() != ".nojekyll":
            return True
        if name.startswith("xilume_website_codex_handoff"):
            return True
        if name.endswith((".pyc", ".tmp", ".bak", ".swp")) or name.endswith("~"):
            return True
    return False


def published(path):
    return (path.as_posix() in ROOT_FILES or path.parts[0] in SITE_DIRS) and not excluded(path)
