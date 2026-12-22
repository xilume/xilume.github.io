# ToolPlace 上架设计者作品

适用：设计者通过 `/toolplace/publish/` 或邮件发来一个设计，要在 ToolPlace 上有自己的页面。整理日期：2026-12-22。

我们对设计者和买方只承诺四件事：一个工作日内回复；佣金 0%，没有上架费；设计者要求下架就下架；数据由设计者提供，熙联迈没有在机械臂上运行过的工具不写“能装、适配、兼容”。回信和页面都不超出这四条。仓库是公开的：邮件原文、邮箱、电话、报价和库存都不进仓库。

> 页面、工具墙和 `catalog.json` 由 `scripts/build-toolplace.py` 生成。它接上 `scripts/toolplace/designs.py` 之前，第 5 步只会检查资料，不会生成页面。

## 一封邮件里有什么

| 文件 | 说明 |
| --- | --- |
| `tool.json` | 必需。设计者在发布页点“保存 tool.json”得到的文件，格式 `toolplace-listing/1`。原样保存，不改 |
| `shape.ply` | 可选。设计者在发布页点“保存外形”得到的文件，有它才能画图 |
| 图片 | 可选。设计者回信发来、并同意我们展示的一张图，WebP，宽度不小于 1200 px |
| 邮件正文 | 设计文件的 https 链接、许可、署名（可以没有，页面写“设计者未署名”） |

## 七步

**1. 当天回信。** 用下面“设计已收到”。把附件存到仓库外的文件夹，例如 `D:\mail\cable-stripper\`。

**2. 上架前核对。** 任何一条不满足就先问设计者，不要猜。

- 链接是 `https://`，自己打开看过，里面确实有设计文件
- 有写明名称的许可。四种写法：`sell` 任何人可以制作和销售；`share` 可以制作和销售，改动要同样公开；`ask` 商业使用要设计者同意；`own` 以仓库里的许可为准，并写出它的名称。
- 发件人有权公开这个设计和图片。有疑问就问一句，把回答留在邮件里
- 名称和一句话是英文，说工具做什么。不写品牌机械臂的型号，不写“兼容、认证、安全”
- 质量、尺寸看起来合理：单位是 kg 和 m，z 是离开机械臂的方向
- 危险部位（高温、刀刃、运动部件、强光）写在 `hazards` 里。`/toolplace/policy/` 规则不允许的东西不上架

**3. 运行一条命令。** 在仓库根目录、独立分支上：

```sh
python scripts/add-design.py D:\mail\cable-stripper\tool.json D:\mail\cable-stripper\shape.ply --slug cable-stripper
```

没有 `shape.ply` 就只写第一个文件；第一个文件可以是 `tool.json`，也可以是存成文本的整封邮件。邮件里说了而文件里没有的，加在后面：`--link https://…`、`--licence sell`、`--licence-name CERN-OHL-P-2.0`、`--licence-link https://…`、`--maker "署名"`、`--maker-link https://…`、`--build maker`（或 `workshop`、`ask`）、`--picture D:\mail\cable-stripper\photo.webp`。

命令把文件放进 `scripts/toolplace/designs/cable-stripper/`，然后在屏幕上说三件事：从文件里取到了什么，缺什么，还要在哪里写什么。它拒绝时只说一句原因，并且什么都不写。常见原因：没有 https 链接；没有许可；卡片超过 512 字节；尺寸大于 2 m 或小于 5 mm（多半是单位错了）；质量大于 50 kg；地址已被工具、征集或页面占用；`shape.ply` 读不了，或和 `tool.json` 的尺寸相差超过 5%。

**4. 补全 `page.json`。** 打开 `scripts/toolplace/designs/cable-stripper/page.json`，按屏幕上的清单写：`name.zh`、`does.zh`、`part.zh`（中文句末不加句号），可选的 `alt`、`words`、`licence.name`。设计者的英文卡片不翻译、不改写。屏幕上“Read these before you go on”下面的每一条都要处理：数字可疑就问设计者，承诺性的词不抄进 `page.json`。

**5. 画图、生成、测试。**

```sh
node scripts/render/designs.cjs scripts/toolplace/designs/cable-stripper
python scripts/build-toolplace.py
python scripts/sync-site-chrome.py
python scripts/build-sitemap.py 2027-01-15 /toolplace/
python scripts/test-designs.py
python scripts/test-toolplace.py
python scripts/build-site.py
python scripts/check-site.py _site
```

第一条用 `shape.ply` 画线稿和点图，放在 `pictures/`，零件上方画出每把工具都带的工具模块（需要 Node.js 24 和 sharp；第 3 步找到 Node 时已经画过）。打开 `pictures/day.webp` 看一眼：正面看不出形状就在 `page.json` 里改 `turn`（角度），再画一次。日期写当天。

**6. 预览，请设计者确认。** 本地打开 `http://127.0.0.1:8000/toolplace/cable-stripper/` 和中文页，桌面和手机宽度都看：名称、署名、链接、许可和数字都要对，页面上要有这一句：“数据由设计者提供，熙联迈没有在机械臂上运行过这把工具”。推送分支，把 Cloudflare 预览地址用“页面可以看了”发给设计者，等对方回复同意。

**7. 发布并回信。** 合并到 `main`，发布后打开 `https://xilume.co/toolplace/cable-stripper/`、中文页、`tool.json` 和工具墙核对，再发“页面已上线”，更新 `docs/WEBSITE_STATUS.md`。

## 修改与下架

- 设计者发来新文件：`python scripts/add-design.py 新的tool.json [新的shape.ply] --slug cable-stripper --update`。`revision` 加一，`changed` 改为当天，`page.json` 里手写的文字保留。然后重复第 5 到 7 步
- 只改文字、链接或许可：直接改 `page.json`，把 `revision` 加一、`changed` 改为当天，重复第 5 到 7 步
- 下架：`python scripts/add-design.py --remove cable-stripper`，然后重复第 5 步和第 7 步。命令删除这个设计的文件夹，只在 `scripts/toolplace/designs/removed.json` 里留下地址、名称和日期。卡片、文件、数据和 sitemap 条目随之消失，原地址只剩一句
- 有人指出设计不安全或是抄来的：一个工作日内回复，核实后下架

## 回信

方括号里的内容每次替换。不写交期、销量、审核结论，不替设计者承诺。

### 设计已收到 / Design received

> [称呼] 你好，
> [工具名] 的资料收到了。我们会核对链接、许可和数据，一个工作日内给你回复。上架不收费，佣金 0%。有不清楚的地方我们会先问你，不会替你填。
> 熙联迈 ToolPlace · contact@xilume.co

> Hello [name],
> We have received the files for [tool name]. We will check the link, the licence and the numbers and answer within one working day. Listing costs nothing and the commission is 0%. Where something is unclear we ask you and do not fill it in for you.
> Xilume ToolPlace · contact@xilume.co

### 页面可以看了 / Your page is ready to look at

> [称呼] 你好，
> [工具名] 的页面做好了，还没有公开：[预览地址]。请看名称、署名、链接、许可和数字是否正确。页面上写明数据由你提供，熙联迈没有在机械臂上运行过这把工具。你回复确认后我们再发布，要改的地方直接告诉我们。
> 熙联迈 ToolPlace

> Hello [name],
> The page for [tool name] is ready and not public yet: [preview address]. Please check the name, your name as maker, the link, the licence and the numbers. The page states that the numbers come from you and that Xilume has not run this tool on an arm. We publish it after you confirm. Tell us what to change.
> Xilume ToolPlace

### 页面已上线 / Your page is live

> [称呼] 你好，
> [工具名] 已经上线：https://xilume.co/toolplace/[slug]/ 。有人提交这把工具的需求时，我们会转给你。要修改或下架，回这封邮件即可。
> 熙联迈 ToolPlace

> Hello [name],
> [Tool name] is live: https://xilume.co/toolplace/[slug]/ . We pass requests for this tool on to you. To change the page or take it down, reply to this email.
> Xilume ToolPlace

### 需求已收到 / Request received

> [称呼] 你好，
> 你对 [工具名] 的需求收到了。这把工具由 [设计者署名] 设计，数据由设计者提供，熙联迈没有在机械臂上运行过。我们会和设计者确认能否制作，一个工作日内回复你。
> 熙联迈 ToolPlace · contact@xilume.co

> Hello [name],
> We have received your request for [tool name]. It is designed by [maker], the numbers come from the maker, and Xilume has not run this tool on an arm. We check with the maker whether it can be built and answer you within one working day.
> Xilume ToolPlace · contact@xilume.co

### 报价 / Quote

> [称呼] 你好，
> [工具名] × [数量] 的报价如下，已经和设计者确认：
> 制作方：[设计者 / 加工厂名称]　价格：[金额与币种]　交期：[制作方给出的日期]　有效期至：[日期]
> 熙联迈不收佣金，价格由制作方确定。接受报价或有问题，请回这封邮件。
> 熙联迈 ToolPlace

> Hello [name],
> Here is the quote for [quantity] × [tool name], confirmed with the maker:
> Built by: [maker / workshop]  Price: [amount and currency]  Delivery: [date given by the builder]  Valid until: [date]
> Xilume takes no commission; the builder sets the price. To accept or to ask a question, reply to this email.
> Xilume ToolPlace

### 这个设计暂时不能上架 / We cannot list this

> [称呼] 你好，
> 谢谢你发来 [工具名]。它现在还不能上架，原因是：[一句话，例如“没有可以公开打开的 https 链接”“还没有许可”“尺寸和形状文件对不上”]。补上之后回这封邮件，我们一个工作日内再看。
> 熙联迈 ToolPlace

> Hello [name],
> Thank you for sending [tool name]. We cannot list it yet, because [one sentence, for example "there is no https link that opens for everyone", "there is no licence yet", "the sizes and the shape file do not agree"]. Reply to this email once that is in place and we look again within one working day.
> Xilume ToolPlace
