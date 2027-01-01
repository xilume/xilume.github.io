# Xilume website

Official website for **Xilume / 熙联迈**, maker of the standard tool interface for robot arms.

Live site: [xilume.co](https://xilume.co/)

This is a plain HTML, CSS, and JavaScript site, with no application build step. English pages live at the repository root; their Simplified Chinese counterparts live under `zh-cn/` and share the root assets.

## Pages

- `/` — what Xilume makes and the ways to start: shop tools, list a tool, integrate an arm
- `/toolplace/` — ToolPlace, the shop for robot arm tools: search, filters, cart. The order goes one page per step: `/toolplace/arms/` (arm library with a page per maker), `/toolplace/base/` (the base for that arm), `/toolplace/` (tools), `/toolplace/order/` (one email address, nothing is paid)
- `/toolplace/<tool>/` — one page of the same kind for every tool, with `tool.json`, `shape.ply` and a PDF data sheet where the tool has figures
- `/toolplace/publish/` — three ways to bring a tool: `publish/scan/` (no electricity: one video around the tool on a sheet of A4), `publish/files/` (powered tools, after the guide `/toolplace/design/`), `/toolplace/suppliers/` (manufacturers write to us). `/toolplace/manual/` and `/toolplace/policy/` are the manual and the rules. Pages after a form end in `sent/` and stay out of search
- `/products/basalt/`, `/toolif/`, `/integration/` — the base on the arm, the open protocol, integration work
- `/products/` — debug tools (CAN FD and serial hardware)
- `/shop/` — priced hardware and purchase options (prepared; see `docs/WEBSITE_SHOP.md` before activation)
- `/shop/checkout/` — per-product review and hosted-payment handoff; no payment links active
- `/solutions/` and `/applications/` — integration choices and actual installation examples
- `/products/interface-ics/` — production XL1326 and XL1326-A devices, plus XL1108 selection inquiries
- `/products/interface-ics/xl1326/` and `/products/interface-ics/xl1326-a/` — individual controller IC selection, datasheets, reference circuits and sample/design-in inquiries
- `/documentation/` — engineering resources with direct product guides
- `/documentation/dual-canfd/` — Dual Mini PCIe CAN FD integration guide
- `/documentation/octant-xe826/` — Octant and XE826 integration guide
- `/documentation/interface-ics/` — IC documentation and reference-circuit links
- `/downloads/` — drivers, software, datasheets, and installation-guide links
- `/products/interface-conversion/` — interface product area and product finder
- `/products/8hub/` — 8-channel USB industrial communication hub (model Octant) with two CAN FD, four RS-485, and two RS-232 channels through one USB host
- `/products/8hub-embedded/` — XE826 internal USB communication module
- `/products/usb-dual-can-fd/` and `/products/usb-canfd-rs485/` — selection pages linking to current named products
- `/products/usb-smbus/` — Battery Display Module for Windows and Linux integration
- `/products/mini-pcie-dual-can-fd/` — Dual Mini PCIe CAN FD interface
- `/products/mini-pcie-canfd-rs485/` — Mini PCIe expansion card with 2 CAN FD and 6 RS-485 channels, US$99 including two DB9 breakout cables
- `/contact/` — direct pricing, product selection and support inquiries, plus email and phone contact options
- `/about/` — the problem Xilume solves, how, and the rules it works by; the wall of flange hole patterns is written by `scripts/build-toolplace.py company`

## Local preview

Use Python 3.12+ and Node.js 24. From the repository root, run:

```sh
python scripts/test-site-tools.py
python scripts/test-pages.py
python scripts/test-toolplace.py
python scripts/test-designs.py
node scripts/test-mesh.mjs
node scripts/test-scan.mjs
node scripts/test-stage.mjs
node scripts/render/datasheet.cjs --check
node scripts/test-order.cjs
node scripts/test-base.cjs
node scripts/test-language-navigation.cjs
node scripts/test-contact-form.cjs
node scripts/test-shop.cjs
node --test scripts/test-stripe-prices.cjs
python scripts/build-site.py
python scripts/check-site.py _site
python -m http.server 8000 --bind 127.0.0.1 --directory _site
```

Open `http://127.0.0.1:8000/`. On systems where Python is named `python3`, substitute that command. Preview the actual publication artifact: absolute navigation and asset URLs require an HTTP server. The builder replaces only this repository's `_site/`; a custom output directory must be new or empty and outside the source tree.

## Shared layout and maintenance

Read `AGENTS.md`, `docs/WEBSITE_CONTEXT.md` and `docs/WEBSITE_STATUS.md` before maintenance. Use a task branch and preserve existing work. Run `python scripts/sync-site-chrome.py` after adding or updating a normal site page. The script explicitly reads and writes UTF-8, and synchronizes the header, official symbol, footer, skip link, favicon, and shared CSS/JavaScript versions across both languages. It processes pages containing a `site-header`; redirect pages and standalone reports are left alone. Build output and original handoff materials are skipped. Edit the script when changing shared navigation or footer content, then rerun it and review the diff. Bump its `VERSION` when shared cached resources change.

On 2026-09-08, the owner explicitly authorized publishing this and future routine maintenance fixes to `xilume.co` after testing and review. Follow task branch → tests and review → merge → production deployment → live verification → status update, without requesting publication permission again for each routine fix. This does not authorize changes to the Logo, model specifications, prices, domain, large-scale page deletion, or unrelated configuration.

## ToolPlace

Every page under `/toolplace/` and `/zh-cn/toolplace/` is written by a script and committed like any other page. Never edit those HTML files by hand.

```sh
python scripts/build-toolplace.py               # every page, or: build-toolplace.py manual arms
python scripts/sync-site-chrome.py              # header, footer, asset versions
python scripts/build-sitemap.py 2026-12-22 /toolplace/   # date and the changed prefixes
python scripts/test-toolplace.py
python scripts/test-designs.py
python scripts/test-pages.py                    # every published page: names, headings, both languages
```

Daily upkeep is described in `docs/TOOLPLACE.md` (Chinese). A maker's design goes live with `python scripts/add-design.py`; the steps, from the mail to the published page, are in `docs/TOOLPLACE_LISTING.md`.

- One module per page in `scripts/toolplace/`; words used in more than one place are in `WORDS` in `core.py`.
- Tools are listed in `scripts/toolplace/catalog.json`, ours and planned ones; a tool by another maker is a folder in `scripts/toolplace/designs/`. For our five tools mass, size, limits, controls and card text come from `toolif/tools.js`, points from `toolif/shapes.js`; nothing is typed twice. Each tool with figures has a fingerprint: when its data changes, raise `revision`, set `changed` and copy the new fingerprint the generator prints.
- Robot arms are in `scripts/toolplace/arms.json` and come in with `scripts/import-arms.py`. A value is copied from the maker's own document, with the address of that document; what the maker does not state stays `null`. Whether Basalt goes onto a flange is computed in `scripts/toolplace/armdata.py`, never typed.
- Status words are fixed. "Basalt supports it", "Adapter plate first", "To be confirmed" and "Not supported" are said only about a base and an arm. A tool that has not run on an arm is never said to fit or to work with one; the pages show numbers instead.
- The page for powered tools reads STL, OBJ and 3MF files in the browser (`toolplace/mesh.mjs`, `toolplace/mesh-worker.mjs`, `toolplace/drop.mjs`); the page for tools without electricity makes a model from a phone video (`toolplace/scan/`). Nothing is uploaded. `scripts/test-mesh.mjs` and `scripts/test-scan.mjs` check the two engines.
- Every product picture shows the tool on the same sheet of A4 (`scripts/scan/cover.cjs`). Pictures of the manual and the guide are drawn by `scripts/render/render.cjs`, share pictures by `scripts/render/share.cjs`, data sheets by `scripts/render/datasheet.cjs`, the blank ToolIF form by `scripts/render/form.cjs`. All of them need Chrome, `playwright-core` and `sharp` in `NODE_PATH`; the site itself needs neither.

## Two layers of pages

Since 2026-12 the site has two layers. Pages rebuilt for the tool base (`products/basalt/`, `toolif/`, `toolif/describe/`, `integration/`, `about/`, `contact/`, `404.html`) carry `<body class="xl">` and load `xl.css` (design system, header, footer) plus `xl-pages.css` (page layouts). The two home pages load `xl.css` and `home.css`. Older debug-tool pages (CAN FD and serial hardware) keep their own stylesheets; the sync script appends `xl.css` and `xl-legacy.css` so they share the same header, footer, type and buttons. Fonts are self-hosted in `fonts/`.

The home page opens on a film in 3D: a robot with two arms and no hands does five jobs in five rooms, and every electric tool gets its call from a language model. It is written in `scripts/stage/`: `film.mjs` holds every pose, call, reading, camera and mark on one clock, `player.mjs` draws it on a vendored copy of three.js r187 in `vendor/three/` (MIT), and the other modules are the robot, the tools, the rooms, the light and the words on the arms (`scripts/stage/README.md`). `node scripts/build-stage.mjs` takes the notes and blanks away and writes the modules that browsers load into `stage/`; do not change those by hand. `home.js` starts the film with `import()` when the browser is wide enough and quiet, and after a tap on a phone. Without a graphics card, on one that is far too slow, with reduced motion or without scripts the still pictures in `images/home/` stay, and the words of the page are the same. `node scripts/test-stage.mjs` checks the film against the public descriptions of the tools: every call has to exist in `toolplace/<tool>/tool.json` with an allowed value, only the electric tools of the shop get calls, no arm leaves the limits of its joints. It compares the words, functions, ranges and readings of the five tools in the section `#skill` of both home pages with the same files: that section is written by hand. It also proves that `stage/` was built from the sources as they are now. Run it after every change in `scripts/stage/`, `stage/` or a `tool.json`.

The bases in the film and in the pictures carry the official wordmark. Its outline was traced from `images/xilume-official-wordmark.jpg`; do not redraw it and do not put it on anything that is not made by Xilume. `stage/geo.mjs` and `stage/rig.mjs` are the older shapes of the tools and of the base. The film does not load them; the upload page of ToolPlace, the datasheets and the scripts in `scripts/render/` and `scripts/scan/` do. The point clouds in `toolif/shapes.js` are sampled from them: run `node scripts/sample-shapes.mjs` after changing `stage/geo.mjs`. Modules use the `.mjs` extension so that `node --check` reads them as modules.

`styles.css` supplies the base layout of the older pages; `site-refinement.css` is loaded after page styles for shared refinements. Product refinements live in `products/product-refinement.css`, documentation styles in `documentation/docs-support.css`, and company/application styles in `company-applications.css`. Retain reciprocal language links and the correct canonical URL when adding translated pages. Add indexable pages to `sitemap.xml`; omit redirects, `noindex` pages, and temporary QA pages.

## Cloudflare Pages and CI

On 2026-10-11, the owner authorized migration to Cloudflare Pages while retaining
the repository, domain and business email. See `docs/WEBSITE_CLOUDFLARE.md` for the
staging and cutover procedure, and `docs/WEBSITE_STATUS.md` for verified progress.
The preview was verified, PR #16 merged, and `xilume.co` switched to Pages.
See `docs/WEBSITE_STATUS.md` for deployed SHAs, production validation and the
separate disabled-payment status.

Cloudflare Pages Free uses Git integration with `xilume/xilume.github.io`: production branch `main`, preview branch `codex/cloudflare-20261011`, framework preset None and repository-root build directory. The build command is `python scripts/build-site.py && python scripts/check-site.py _site`; the output directory is `_site`. Publish that checked output, never the repository root. Confirm the deployed SHA, build log and preview `X-Robots-Tag: noindex` response before promotion.

`.github/workflows/pages.yml` runs checks only for pull requests, website changes on `main` and manual runs. It retains Python 3.12 and Node.js 24 regressions, the build, artifact checks and JavaScript syntax checks; it neither uploads nor deploys to GitHub Pages. Pushes changing only `AGENTS.md`, `README.md` or `docs/**` skip GitHub CI; pull requests still run checks. Cloudflare Git builds are controlled separately in the Pages project.

The publication allowlist lives in `scripts/site_files.py`. Add each new root asset there; approved site directories are copied recursively with maintenance files excluded. `scripts/check-site.py` checks the actual artifact, local targets and anchors, sitemap/canonical/hreflang, JSON-LD syntax, manifest resources and the four protected robots tags. It rejects maintenance files in the artifact. Files in this public repository must still contain no secrets or private business information.

**Historical GitHub Pages release, 2026-09-08:** the pre-migration Pages API check found legacy branch publishing alongside the custom workflow. Following the owner's authorization, Source was switched to **GitHub Actions** and verified at `2026-09-08T07:53:30Z`: `build_type: workflow`, `cname: xilume.co`, `https_enforced: true`. The retained `source: main /` field does not override the workflow build type. PR #3 deployed commit `322902a62883e701a2c348ced358e73e07146972` successfully in [Actions run 34202648965](https://github.com/xilume/xilume.github.io/actions/runs/34202648965). Live checks confirmed all 200 publication files accessible, 115 text resources matching the artifact and six maintenance paths returning 404. See `docs/WEBSITE_STATUS.md` for evidence and validation limits.

After deployment, verify the intended Cloudflare deployment SHA and live pages, navigation, language links and downloads. Confirm `/README.md`, `/AGENTS.md`, `/docs/WEBSITE_CONTEXT.md` and `/scripts/sync-site-chrome.py` return 404. Update `docs/WEBSITE_STATUS.md` with separate modified/tested/pushed/deployed/live-verified states. Follow `docs/WEBSITE_CLOUDFLARE.md` for migration and cutover; `docs/WEBSITE_RELEASE.md` retains the previous GitHub Pages release and recovery procedure.

## Status

XL1326 and XL1326-A are production devices. Octant and Dual Mini PCIe CAN FD have published single-unit pricing; configurable modules and interface ICs use inquiry-based sample and volume pricing. Product pages and current datasheets are the source of truth for specifications.
