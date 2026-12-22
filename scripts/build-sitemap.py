#!/usr/bin/env python3
"""Keep sitemap.xml in step with the pages: every indexable page once, with the same language links as in its head.

    python scripts/build-sitemap.py 2026-12-22                    new pages get this date, pages that are gone leave
    python scripts/build-sitemap.py 2026-12-22 /toolplace/ /about/    pages below these addresses also get this date
    python scripts/build-sitemap.py 2026-12-22 /                  every page gets this date

Dates, frequencies and priorities of the other pages stay as they are. Standard library only.
"""
from html.parser import HTMLParser
from pathlib import Path
from xml.sax.saxutils import escape
import re
import sys
import xml.etree.ElementTree as ET

from site_files import published

ROOT = Path(__file__).resolve().parents[1]
SITE = 'https://xilume.co'
NS = {'s': 'http://www.sitemaps.org/schemas/sitemap/0.9'}


class Head(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.canonical, self.robots, self.alternates, self.header = '', '', [], False
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'link' and a.get('rel') == 'canonical':
            self.canonical = a.get('href', '')
        elif tag == 'link' and a.get('rel') == 'alternate' and a.get('hreflang'):
            self.alternates.append((a['hreflang'], a.get('href', '')))
        elif tag == 'meta' and a.get('name') == 'robots':
            self.robots = a.get('content', '').lower()
        elif tag == 'header' and 'site-header' in a.get('class', ''):
            self.header = True


def order(url):
    """Main pages first, each followed by its Chinese page."""
    path = url[len(SITE):]
    zh = path.startswith('/zh-cn/')
    path = path[len('/zh-cn'):] if zh else path
    first = ['', 'toolplace', 'products/basalt', 'toolif', 'integration', 'about', 'contact']
    local = path.strip('/')
    return (first.index(local) if local in first else len(first), not local.startswith('toolplace'), local, zh)


def main():
    if len(sys.argv) < 2 or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', sys.argv[1]):
        sys.exit(__doc__)
    date, touched = sys.argv[1], sys.argv[2:]
    known = {}
    for entry in ET.parse(ROOT / 'sitemap.xml').findall('s:url', NS):
        known[entry.findtext('s:loc', '', NS)] = {k: entry.findtext(f's:{k}', '', NS) for k in ('lastmod', 'changefreq', 'priority')}
    pages = {}
    for file in ROOT.rglob('*.html'):
        rel = file.relative_to(ROOT)
        if not published(rel):
            continue
        head = Head(file.read_text(encoding='utf-8'))
        here = f'{SITE}/' + ('' if rel.parent.as_posix() == '.' else rel.parent.as_posix() + '/')
        if not head.header or 'noindex' in head.robots or head.canonical != here:
            continue
        old = known.get(here)
        entry = old or {'lastmod': date, 'changefreq': 'monthly', 'priority': '0.7'}
        path = here[len(SITE):]
        bare = path[len('/zh-cn'):] if path.startswith('/zh-cn/') else path
        if any(bare.startswith(t) or path.startswith(t) for t in touched):
            entry['lastmod'] = date
        pages[here] = (head.alternates, entry)
    out = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"', '        xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for url in sorted(pages, key=order):
        alternates, entry = pages[url]
        out += ['  <url>', f'    <loc>{escape(url)}</loc>']
        out += [f'    <xhtml:link rel="alternate" hreflang="{lang}" href="{escape(href)}" />' for lang, href in alternates]
        out += [f'    <{k}>{entry[k]}</{k}>' for k in ('lastmod', 'changefreq', 'priority') if entry[k]]
        out.append('  </url>')
    out.append('</urlset>')
    (ROOT / 'sitemap.xml').write_text('\n'.join(out) + '\n', encoding='utf-8', newline='\n')
    print(f'{len(pages)} pages: {len(set(pages) - set(known))} new, {len(set(known) - set(pages))} removed')


main()
