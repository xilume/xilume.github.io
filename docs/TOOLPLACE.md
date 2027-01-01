# ToolPlace 日常维护

适用：`/toolplace/` 下的中英文页面。整理日期：2026-12-28。

ToolPlace 是机械臂工具的商城。买方按一个方向走，一步一页：选机械臂 → 选底座 → 选工具 → 填邮箱下单。这些页面由脚本生成，HTML 不手改：先改数据或 `scripts/toolplace/` 里的模块，再运行下面的命令。别人发来的工具另见 `docs/TOOLPLACE_LISTING.md`，表单见 `docs/WEBSITE_CONTACT.md`，页面为什么是现在的样子见 `docs/WEBSITE_CONTEXT.md` 的“2026-12-22 第六轮”。

## 页面

| 页面 | 地址 | 模块 |
| --- | --- | --- |
| 商城 | `/toolplace/` | `shop.py` |
| 首页上的五件工具 | `/` 里两行 `row of tools` 注释之间 | `home.py`，用 `build-toolplace.py home` 生成，不手改 |
| 首页上的法兰孔位墙，只有图，没有字 | `/` 里 `flange wall` 一对注释之间，没有这对注释就不写 | `home.py`，图由 `company.py` 画，同样用 `build-toolplace.py home` 生成 |
| 公司页上的法兰孔位墙和“支持多少款”的横条 | `/about/` 里 `flange wall`、`base and arms` 两对注释之间 | `company.py`，用 `build-toolplace.py company` 生成，不手改 |
| 工具的商品页，全部用同一个模板 | `/toolplace/<slug>/` | `tool.py` |
| 给智能体用的 skill，只有熙联迈自己的用电工具有 | `/toolplace/<slug>/SKILL.md` | `data.py` 的 `skill()` |
| 机械臂库，以及每家厂商一页对照表 | `/toolplace/arms/`、`/toolplace/arms/<厂商>/` | `arms.py` |
| 底座 | `/toolplace/base/` | `base.py` |
| 订单、已提交 | `/toolplace/order/`、`/toolplace/order/sent/` | `order.py`、`order_sent.py` |
| 发布工具（三种办法的入口） | `/toolplace/publish/` | `publish.py` |
| 不用电的工具：A4 纸扫描 | `/toolplace/publish/scan/` | `scan.py` |
| 用电的工具：发来设计文件 | `/toolplace/publish/files/` | `files.py` |
| 设计教程 | `/toolplace/design/` | `guide.py` |
| 工具厂家合作 | `/toolplace/suppliers/` | `suppliers.py` |
| 使用手册、规则 | `/toolplace/manual/`、`/toolplace/policy/` | `manual.py`、`policy.py` |

模块在 `scripts/toolplace/`，同名的样式和脚本在 `toolplace/`。中文页面在 `zh-cn/` 下的同名地址。页面框架、顶栏、四步进度、商品卡片和购物车在 `core.py`、`toolplace.css`、`toolplace.js`，只有一份。

## 每次都一样的几步

```sh
python scripts/build-toolplace.py                        # 全部页面；只生成几页：build-toolplace.py arms order
python scripts/sync-site-chrome.py                       # 页头、页脚、资源版本、分享图地址
python scripts/build-sitemap.py 2026-12-28 /toolplace/ /zh-cn/toolplace/   # 当天日期和改动的前缀
python scripts/test-pages.py
python scripts/test-toolplace.py
node scripts/test-order.cjs
node scripts/test-base.cjs
python scripts/build-site.py
python scripts/check-site.py _site
```

生成器停下来时会说明原因。最常见的一种：工具的数据变了，指纹没有更新。照它给的值改 `catalog.json` 的 `data`，把 `revision` 加一，`changed` 写当天。

## 东西在哪里

| 要改什么 | 改哪里 |
| --- | --- |
| 熙联迈五把工具的质量、尺寸、限值、控制项、读数、六行描述 | `toolif/tools.js`。首页、ToolIF 页和 ToolPlace 都从这里取 |
| 工具的编号、名称、一句话、类目、状态、价格、搜索词、使用方法 | `scripts/toolplace/catalog.json` 的 `tools` |
| 中文商品卡在手机上从哪里换行 | 同一个文件里工具的 `phrases`：和 `does.zh` 一字不差，用 `\|` 标出一行可以结束的地方。逗号、顿号后面自动可以换行，连着超过八个字才要写 |
| `SKILL.md` 里每个函数设定什么 | 同一个文件里工具的 `sets`：每个控制项最多四个英文单词，例如 `"turn": "speed of the bit"`。只有熙联迈自己的用电工具要写 |
| 商品页的“供电”一行 | 同一个文件里工具的 `supply`：写 `"basalt"` 就是由底座供电，页面有这一行 |
| 类目 | 同一个文件的 `categories` |
| 机械臂 | `scripts/toolplace/arms.json`，用 `scripts/import-arms.py` 写，不直接编辑 |
| 哪些机械臂排在最前 | `scripts/toolplace/armdata.py` 的 `COMMON` |
| 多个页面共用的句子和状态名 | `scripts/toolplace/core.py` 的 `WORDS` |
| 工具的图片和 3D 模型 | `images/toolplace/tools/<slug>.webp`、`-s.webp`、`-turn.webp`、`.glb` |
| 数据手册 PDF | `node scripts/render/datasheet.cjs`，数字来自上面的数据，不手写 |
| 空白工具表格 PDF | `node scripts/render/form.cjs`。改过 `/toolif/describe/` 的问题或 `datasheet.css` 以后要再运行一次，`--check` 会说要不要 |
| 导航、页脚、分享图对应关系 | `scripts/sync-site-chrome.py` |
| 旧地址转到哪里 | 根目录的 `_redirects` |
| 服务器随某个文件发出的信息，例如文件类型 | 根目录的 `_headers` |

## 常见的事

**给工具定价格。** 在 `catalog.json` 把那把工具的 `price` 从 `null` 改成 `{ "usd": 0, "cny": 0 }` 里的真实数字，两种货币都由熙联迈给出，不换算、不估计。没有价格的写“询价”。至少两把工具有价格以后，商城才出现按价格筛选和排序。

**工具往前走一步。** `status` 只有三种：`planned` 规划中、`soon` 即将推出、`available` 可以订购。规划中的工具没有质量、尺寸和价格，页面写明下单时带上它就是登记需求。改成 `soon` 或 `available` 之前，数据必须是量出来的，图片必须是这把工具自己的：不用电的在 `catalog.json` 里写 `mass_kg`、`size_mm`、`reach_mm`，用电的写进 `toolif/tools.js`，步骤见 `docs/TOOLPLACE_LISTING.md` 的“我们自己的工具”。编号公开以后不再改，也不给别的工具用。

**加机械臂，或改一个数值。** 只抄厂商公开的资料，写上资料地址：先用厂商自己的网站，没有再用经销商网站上的厂商文件或存档网页。厂商没有写的留 `null`，不从相似型号推断，不凭印象写。把新的行写进仓库外的一个 JSON 文件，例如：

```json
{ "rows": [ { "id": "maker-model-900", "maker": "Maker", "maker_zh": "厂商中文名", "series": null, "model": "Model 900", "also": ["M900"], "kind": "cobot", "axes": 6,
  "payload_kg": 5, "payload_note": null, "reach_mm": 900, "reach_note": null, "mass_kg": 22, "mass_note": null, "repeat_mm": 0.03,
  "flange": "ISO 9409-1-50-4-M6", "pcd_mm": 50, "holes": 4, "thread": "M6",
  "supply_v": [24], "supply_a": 1.5, "supply_note": null, "bus": ["RS-485", "DIO"], "bus_note": null,
  "sold": "current", "source": "https://…", "source_flange": "https://…", "source_wrist": null, "flange_from": "maker" } ] }
```

```sh
python scripts/import-arms.py D:\work\new-arms.json --month 2027-01 --dry     # 先看会改什么
python scripts/import-arms.py D:\work\new-arms.json --month 2027-01
```

- `id` 相同就替换旧的一行。改一个数值，也是从 `arms.json` 抄出那一行，改好再导入
- “支持 / 不支持 / 待确认”不手写，由程序按法兰算：50 mm 圆周上四个 M6（七孔、八孔的样式包含这四个孔）是支持，别的孔位是不支持，没有查到法兰或螺钉公开数据的是待确认。六孔均布的样式不包含这四个孔。“先装转接板”是例外：只给 `PLATES` 里点名的机械臂，见下面“给一款机械臂加转接板”。规则在 `scripts/toolplace/armdata.py` 的 `basalt()`；改了规则，再运行一次 `python scripts/import-arms.py`（不带文件），全部机械臂会按新规则重算
- 选底座的页面把末端供电和总线标成“一致”还是“待确认”，由 `armdata.py` 的 `doubts()` 按备注决定。导入新的机械臂以后读一遍它们的备注；出现新的限制说法，在 `scripts/test-base.cjs` 里加一个例子
- `bus` 里的 `wires` 是只有几根用户线、没有自己的供电和总线；`[]` 是明确没有；`null` 是没有查到公开数据，页面上写“未查到 / No data”。不写“厂商没有公布”：我们只知道自己没有查到
- 并联机器人的 `reach_mm` 写工作范围的直径
- 几个 `…_note` 说明旁边那个数字的条件，中英文各一句，不带句号
- 厂商已经有后续型号或不再销售的写 `"sold": "ended"`，页面显示“旧型号”

导入以后运行 `python scripts/build-toolplace.py` 和 `python scripts/sync-site-chrome.py`。厂商页、公开的 `arms.csv`、`arms.json`、`list.json`、底座页用的小文件，公司页的法兰孔位墙，以及全站写着的数量，都在这一次一起更新。`arms.json` 多了一个字段时，要在 `manual.py` 的“数据文件”一节补一行说明，`scripts/test-toolplace.py` 会检查。

**改图片。** 所有工具的图都由同一个程序画：同一张 A4 纸、同一个角度、同一束光、同一个比例，大小可以直接比较。做法见 `docs/TOOLPLACE_LISTING.md`。不给单把工具另做图。规划中的工具的模型在 `scripts/scan/models/`，改完先用 `node scripts/scan/preview.cjs --out 文件夹 slug` 看四个方向。机械臂的图由 `toolplace/arm-draw.js` 按类型、轴数、臂展和负载画出，不用厂商的照片。分享图由 `scripts/render/share.cjs` 画，图上的字在 `scripts/render/share.json`；工具的分享图自动生成。这些脚本要 Chrome，`NODE_PATH` 里要有 `playwright-core` 和 `sharp`。

**删图片。** 先看 `scripts/check-site.py` 的 `named_by_scripts()`。有些图片的文件名是脚本拼出来的（ToolIF 页的夜间图、首页网络图里的小图、商城的缩略图），在网页和样式里搜不到名字，看上去像没人用。给脚本加一种新的拼法时，把它也写进那个函数：少一张，`check-site.py` 就停下来。

**改投稿页的短片。** 示例视频是 `images/toolplace/scan/example.mp4`。页面上循环播放的小短片 `loop.mp4` 由它生成：`node scripts/scan/loop.cjs --out 文件夹`，看过再放进 `images/toolplace/scan/`。换了示例视频，封面 `loop.webp` 和 `scripts/toolplace/scan.py` 里手机的角度（`PATH`）也要换。

**改设计教程。** 文字在 `scripts/toolplace/guide-text.json`，中英文并排；尺寸图由 `guide_draw.py` 画。教程里的渲染图由 `scripts/scan/guide.cjs` 画，场景在 `scripts/scan/models/guide/scenes.mjs`。重画步骤图以后再运行 `node scripts/scan/models/guide/thumbs.cjs`（要有 sharp），它从步骤图裁出教程第一屏的八张小图。锚点（`#interface`、`#size`、`#supply`、`#step-1` 等）被别的页面引用，不改名。没有公布的数字（工具模块高度、允许的扭矩和下压力、工具质量上限、输入电容）不写进教程。教程里的“联系工程师”通向联系页的“设计协助”，说法是“设计协助和技术支持全部免费，我们在一个工作日内回复”。

**改公司页的三张图。** 同一把电动螺丝刀，分别由人手、一款机械臂和另一款机械臂拿着，橙色只用来表示专门为这一款机械臂和这一把工具做的零件。画法和设计教程的图相同：`node scripts/scan/guide.cjs now-hand now-arm now-other`，成图直接写进 `images/company/`，每张一大一小（1280 × 1600 和 640 × 800）；先看小样时加 `--look 文件夹`。场景在 `scripts/scan/models/guide/now*.mjs`。画里的机械臂是示意，不照着任何型号画，也不带品牌。

**多一款底座。** 要改的地方：`armdata.py` 的 `basalt()`（哪种法兰配哪款底座）、`base.py`、`site.js` 里的 `XLOrder.setBase`、`docs/WEBSITE_CONTEXT.md` 里关于底座的决定。改之前先问用户规格和名称。

**给一款机械臂加转接板。** 先问用户：转接板有没有、装在哪款机械臂上、叫什么、能不能发货。同一块板多一款机械臂，在 `armdata.py` 的 `PLATES` 和 `site.js` 的 `PLATED` 里都加上它的 `id`（`site.js` 靠它改正访客以前存在浏览器里的订单），运行 `python scripts/import-arms.py`（不带文件），再生成页面；库里这款机械臂的法兰必须和这块板写明的孔位相同，否则仍然是“不支持”。多一块不同的板，要先让名字跟着机械臂走：现在 `site.js`、`core.py` 的 `SAY`、`base.py`、`integration/integration.js` 都直接写着“B601 转接板”，`scripts/test-toolplace.py` 会提醒。订单里不单独保存转接板，它由机械臂的 `basalt: "plate"` 得出，数量等于 Basalt 的数量。转接板可以发货以后，把 `base.py`、`toolplace.js`、`policy.py`、`manual.py`、`core.py`、`integration/integration.js`、中英文公司页（`about/index.html` 和 `zh-cn/about/index.html`）以及 `docs/TOOLPLACE_LISTING.md` 的中英文回信里“即将推出”的说法一起改掉。

**改了共用的脚本或样式。** 把 `scripts/sync-site-chrome.py` 的 `VERSION` 改成新值并同步，否则回访的浏览器会用旧文件。

## 写字的规矩

- “支持 / 先装转接板 / 不支持 / 待确认”只说底座和机械臂。工具不写能装、适配、兼容，英文不写 fits、works with、compatible，只把工具质量和机械臂负载并排摆出来。
- 熙联迈的工具和别人的工具用同样的页面、图片和字段，最多标“熙联迈官方”。只有 `SKILL.md` 例外，见“地址”一节。
- “开发中 / In development”只用在以后的底座上。
- “开放 / open”只说 ToolIF 协议和描述格式。ToolPlace 上的文件叫“公开 / public”。
- 不放销量、收藏、评价、下载量、库存和倒计时。真有了也要能核对来源。
- 每个动作在全站只有一个名字。改名时把旧名字加进 `scripts/test-pages.py` 的 `RETIRED`，漏改的地方会被找出来。
- 中英文一起改。`test-pages.py` 会比较两种语言的链接和结构。

## 地址

已经公开的地址不变：`/toolplace/<slug>/`、`tool.json`、`SKILL.md`、`shape.ply`、`catalog.json`、`arms.csv`、`arms.json`。机器人和别人的网页可能直接引用它们。`tool.json` 的字段含义写在手册的“数据文件”一节；改字段名就等于换格式，要先改手册并提高 `revision`。页面要搬家时，在 `_redirects` 里加一行，`scripts/check-site.py` 会检查目标是否存在。

**给智能体用的 skill。** `SKILL.md` 用智能体 skill 的开放格式（[agentskills.io](https://agentskills.io/specification)）：`name` 就是文件夹的名字，`description` 写工具做什么、什么时候用。正文依次是工具卡（和工具里存的一字不差）、主要危险、函数、读数和规则。每个函数写明它设定什么、范围、关闭值和一个例子，例子里的数值取自工具卡。函数下面写机器人停止发送指令时工具怎么做，以及工具发现不了智能体没有回答；带数值的工具还写数值超出范围时怎么做。文件由 `scripts/toolplace/data.py` 的 `skill()` 从 `tool.json` 的同一份数据写出，工具的数据改了，它就一起更新；每个函数“设定什么”来自 `catalog.json` 的 `sets`，规则由 `data.py` 的 `kept()` 按工具挑选：四条每件工具都有；会转、会切、会出料的工具多一条做事的顺序 `WAY`；有时间上限的工具多一条 `AGAIN`，写自动关掉以后怎么接着干；带数值的工具多一条 `CHOICE`。文件小于 2,500 字节，要让人一眼看完，同一句话不写两遍。智能体会照着 skill 去做，而别人写的工具说明来自我们不认识的人，所以只给熙联迈自己的工具生成。`scripts/test-toolplace.py` 会逐项核对它和 `tool.json`，也会核对商品页写的文件夹名、ToolIF 页 `#calls` 里的函数和数值，并检查别人的工具没有这个文件。根目录的 `_headers` 让浏览器把它当文字打开，不当下载；以后再公开别的 `.md` 文件，也要在那里加一行，每个地址只能有一条规则写 `Content-Type`，`scripts/check-site.py` 会检查。
