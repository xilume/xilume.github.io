# ToolPlace 日常维护

适用：`/toolplace/` 下的中英文页面。整理日期：2026-12-22。

这些页面由脚本生成，HTML 不手改。先改数据或 `scripts/toolplace/` 里的模块，再运行下面的命令。设计者发来的作品另见 `docs/TOOLPLACE_LISTING.md`，表单见 `docs/WEBSITE_CONTACT.md`，页面为什么是现在的样子见 `docs/WEBSITE_CONTEXT.md`。

## 每次都一样的几步

```sh
python scripts/build-toolplace.py                        # 全部页面；只生成几页：build-toolplace.py arms request
python scripts/sync-site-chrome.py                       # 页头、页脚、资源版本、分享图地址
python scripts/build-sitemap.py 2026-12-22 /toolplace/   # 当天日期和改动的前缀
python scripts/test-pages.py
python scripts/test-toolplace.py
python scripts/build-site.py
python scripts/check-site.py _site
```

生成器停下来时会说明原因。最常见的一种：工具的数据变了，指纹没有更新。照它给的值改 `catalog.json` 的 `data`，把 `revision` 加一，`changed` 写当天。

## 东西在哪里

| 要改什么 | 改哪里 |
| --- | --- |
| 工具的质量、尺寸、限值、控制项、读数、六行描述 | `toolif/tools.js`。首页、ToolIF 页和 ToolPlace 都从这里取 |
| 工具的外形点 | 先改 `stage/geo.mjs`，再运行 `node scripts/sample-shapes.mjs` 写出 `toolif/shapes.js` |
| 工具在 ToolPlace 上的一句话、搜索词、图片说明、进度 | `scripts/toolplace/catalog.json` 的 `tools` |
| 征集 | `scripts/toolplace/catalog.json` 的 `briefs` |
| 机械臂数据 | `scripts/toolplace/arms.json` |
| 多个页面共用的句子和状态名 | `scripts/toolplace/core.py` 的 `WORDS` |
| 某一页的版式和文字 | `scripts/toolplace/<页名>.py`，样式和脚本在 `toolplace/<页名>.css`、`.js` |
| 导航、页脚、分享图对应关系 | `scripts/sync-site-chrome.py` |

## 常见的事

**加一台机械臂，或改一个数值。** 只抄厂商自己的资料，写上资料地址和数值所在的文件名。厂商没有写的留 `null`，不从相似型号推断。`flange_key`、`supply_key`、`bus_key` 是核对页的选项，拿不准就留 `null`，由访客自己选。厂商对负载或电流有补充时，写成中英文各一条短语，不带句号和括号：`note` 说负载，`supply_note` 说电流，例如用几根针脚、在哪个接口；表格里排成小字，核对结果和需求单里放在电流后面的括号里。没有补充就不写这两个字段。改完把 `checked` 改成当月，再运行上面几步；页面上的台数、厂商数和 CSV、JSON 文件会一起更新。

**一把工具往前走一步。** `catalog.json` 里的 `steps` 是已经完成的步数，一共四步：描述、外形、在机械臂上运行、实拍视频。没有日期和视频，不写“已在机械臂上运行”。工具能报价时才改状态名，状态名只用 `WORDS` 里有的几种。

**加一条征集。** 在 `briefs` 里照现有的写一条，图用 `node scripts/render/render.cjs` 画（外形在 `scripts/render/briefs.mjs`）。

**改图。** 工具、征集、机械臂和手册的图由 `scripts/render/render.cjs` 画，分享图由 `scripts/render/share.cjs` 画，图上的字在 `scripts/render/share.json`。两者都要 Chrome，`NODE_PATH` 里要有 `playwright-core` 和 `sharp`。先用 `--out` 画到别的文件夹，看过再替换。

**改了共用的脚本或样式。** 把 `scripts/sync-site-chrome.py` 的 `VERSION` 改成新值并同步，否则回访的浏览器会用旧文件。

## 写字的规矩

- 没有在机械臂上运行过的工具只摆数字，不写能装、适配、兼容，英文不写 fits、works with、compatible。
- “开放 / open”只说 ToolIF 协议和描述格式。ToolPlace 上的文件叫“公开 / public”。
- 不放销量、收藏、评价、下载量。真有了也要能核对来源。
- 每个动作在全站只有一个名字。改名时把旧名字加进 `scripts/test-pages.py` 的 `RETIRED`，漏改的地方会被找出来。
- 中英文一起改。`test-pages.py` 会比较两种语言的链接和结构。

## 地址

已经公开的地址不变：`/toolplace/<slug>/`、`tool.json`、`shape.ply`、`catalog.json`、`arms.csv`、`arms.json`。机器人和别人的网页可能直接引用它们。`tool.json` 的字段含义写在手册的“数据文件”一节；改字段名就等于换格式，要先改手册并提高 `revision`。
