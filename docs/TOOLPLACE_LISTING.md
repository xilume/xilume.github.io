# ToolPlace 上架别人的工具

适用：有人从“发布工具”页或用邮件发来一把工具，要放进商城。整理日期：2026-12-22。第一次做，先把“先练一次”走一遍。

别人的工具和我们的工具用同样的四个文件、同样的字段、同样的商品页。只有 `SKILL.md` 例外：智能体会照着它做，所以别人写的说明不生成这个文件，见 `docs/TOOLPLACE.md` 的“地址”一节。没有一步要手改 HTML，也没有一张图要手画。

**我们承诺的只有四件事**：一个工作日内回复；佣金 0%，没有上架费；对方要求下架就下架；页面写明设计和数据由提供方给出。**我们不说**一把工具能用在哪台机械臂上，回信和页面都不写“能装、适配、兼容”。仓库是公开的，邮件原文、邮箱、电话、视频链接和报价都不进仓库。

## 收到的是什么

| 哪条路 | 邮件 | 随后收到 |
| --- | --- | --- |
| A 不用电的工具，由 Lumi 夹持 | 表单邮件，主题是 `ToolPlace tool, no electricity` 或者 `ToolPlace 不用电的工具`。质量的单位是克，`1,250` 是 1250 克，`0,25` 是小数 | 网页保存的模型（`.glb`）附在同一封邮件里，“模型文件”（`Model file`）一行写着它的名字；或者邮件里有视频的链接。没有附上的，回信请对方补发。视频生成不了模型的，对方在同一封邮件里附上自己的 3D 文件，邮件里写着 `"model":{"from":"file"}` |
| B 用电的工具 | 表单邮件，主题是 `ToolPlace design` 或者 `ToolPlace 工具设计`，里面有设计的链接，或者写着 `Files: attached to this email`（`文件：附在这封邮件里`） | 3D 文件：STL、OBJ、3MF、PLY 或 GLB，附在同一封邮件里或在链接里 |
| B，但是只要 ToolIF 描述 | 同一张表单，里面有 `Listing` 或 `上架` 一行 | 不上架，把写好的描述用邮件发给对方 |
| 工具厂家 | 普通邮件：产品页面或型号、数量、供电和功率、外壳能不能改 | 谈妥以后收到 3D 文件，按 B 上架 |
| C 我们规划中的工具 | 没有邮件 | 见“我们自己的工具” |

## 准备

Python 3.12、Node.js 24 和 Chrome。画图和数据手册还要三个包，装在仓库外，只装一次。第二行每开一个新的 PowerShell 窗口都要写：

```powershell
npm.cmd install --prefix D:\tools playwright-core sharp pdf-lib
$env:NODE_PATH = 'D:\tools\node_modules'
```

下面的命令都在仓库根目录、独立分支上运行。邮件和附件存在仓库外，例如 `D:\mail\`。

## 先练一次

一把用电的剥线钳，一把用手机拍出来的提袋钩。命令都带 `--dry-run`，不改仓库里的任何东西：

```sh
python scripts/add-design.py scripts/toolplace/fixtures/stripper-mail.txt scripts/toolplace/fixtures/stripper.stl --dry-run
python scripts/add-design.py scripts/toolplace/fixtures/hook-mail.txt scripts/toolplace/fixtures/hook.glb --name-en "Practice hook" --dry-run
python scripts/add-design.py scripts/toolplace/fixtures/hook-mail.txt --dry-run
```

前两条写出读到的资料、尺寸、还缺什么，以及图片在哪个文件夹。打开里面的 `look.jpg`：新工具摆在我们的两把工具中间。看完把那个文件夹删掉。第三条没有给 3D 文件，可以看到它拒绝时怎么说。

## 四步

**1. 存邮件，先试一次。** 表单邮件整封另存为 `.eml`，Outlook 选“仅文本”（`.txt`）。附件存在旁边。给出邮件和 3D 文件；3D 文件还没有收到，就只给邮件：

```sh
python scripts/add-design.py D:\mail\stripper.eml D:\mail\part.stl --dry-run
```

缺什么、哪里不对，屏幕上一次全部列出，每一条都写明怎么办。要由对方回答的，下面有写好的中文和英文，直接贴进回信。

**2. 自己核对，然后只回一封信。** 下面几条程序看不出来：

- 打开链接：不用登录，里面有设计文件，许可和表单里选的一致
- 读名称和那一句话：不写机械臂，不写别人的品牌，不承诺什么。程序只认得常见的名字。英文不通顺可以替对方改，意思不变，对方看预览时会确认
- 有没有高温、刀刃、运动部件、强光。两张表单都问这一条，都可以不答。选了“没有”或“以上都没有”，就是对方说没有，不用再问。没有答的，看模型和说明，问过对方再写 `--hazards "sharp edge"`，没有就写 `--hazards none`
- `/toolplace/policy/` 不收武器和抄袭的设计。对方有权公开这把工具
- 有人订购时由谁供货。暂时没有人供货的，加 `--status soon`

都清楚了，用“工具已收到”回信。有一条不清楚，用“这把工具暂时不能上架”，一次问完。不猜，也不替对方填；只有用途可以由我们选。

**3. 写上答复，看图，上架。** 存好的邮件不改。对方的答复和我们的决定写在命令后面，还是先试：

```sh
python scripts/add-design.py D:\mail\stripper.eml D:\mail\part.stl --category cut --licence sell --mass 410g --hazards "moving blade, sharp edge" --dry-run
```

打开屏幕上说的 `look.jpg`。看不出中间那把不是我们的，才上架。不对就在命令后面加：

| 看到的 | 加上 |
| --- | --- |
| 尺寸和表单不一样 | 屏幕上写着加哪一个：单位不同加 `--unit cm`，文件对而表单填错加 `--measure` |
| 单位是猜的 | 问清楚工具有多长，再加 `--unit mm`，或 `cm`、`m`、`in` |
| 倒着或横着 | `--up z`，写文件里朝上的方向：`x`、`y`、`z`、`-x`、`-y`、`-z` |
| 正面看不到，或者左右反了 | `--turn 90`，转动的角度，从文件原来的方向算起；反了是 `--turn 180`，屏幕上已经写着 turned 180 的用 `--turn 0` |
| 应该躺着、立着、头朝下 | `--lie`、`--stand`、`--hang` |
| 文件没有颜色，配得不好看 | `--colour orange,black`，或只改第三个零件 `--colour 3=steel` |
| 拍出来的模型缺一块，或者边缘毛糙 | 不上架，见“只有视频，或者拍不出来” |

工具厂家没有填表。在 `https://xilume.co/zh-cn/toolplace/publish/files/` 打开他的 3D 文件，替他填好，不发送，点“保存描述文件（tool.json）”，用它代替邮件：

```sh
python scripts/add-design.py D:\mail\tool.json D:\mail\polisher.3mf --licence shown --dry-run
```

全部选项见 `python scripts/add-design.py --help`。图和资料都对了，去掉 `--dry-run` 再运行一次。命令给出下一个编号（从 TP-2001 开始，用过的不再用），把资料写进 `scripts/toolplace/designs/<slug>/`，把四个文件写进 `images/toolplace/tools/`。最后把存好的邮件改名为编号，例如 `D:\mail\TP-2001.eml`：以后有人订购，对方的邮箱只能在这里找到。

**4. 补文字，生成，给对方看，发布。** 按屏幕上的清单补 `scripts/toolplace/designs/<slug>/page.json`。对方只写了一种语言，另一种由人来写，程序不翻译。中文句末不加句号。步骤里的控制项，中文写“把转速设为 40”，英文写机器人读到的名称：`Set speed to 40.`。卡片的英文超过 512 字节，由我们改短。表单里有两个选填项，命令只在屏幕上提醒，不写进仓库，也不上页面：“你的单价和币种”报价时用；“实际高度”已经算进模型和尺寸。然后，日期写当天：

```sh
node scripts/render/share.cjs cable-stripper
node scripts/render/datasheet.cjs cable-stripper      # 两种语言的数据手册，改过数据以后要再运行一次
python scripts/build-toolplace.py
python scripts/sync-site-chrome.py
python scripts/build-sitemap.py 2026-12-28 /toolplace/cable-stripper/
python scripts/test-designs.py
python scripts/test-pages.py
python scripts/test-toolplace.py
node scripts/test-order.cjs
python scripts/build-site.py
python scripts/check-site.py _site
python -m http.server 8000 --bind 127.0.0.1 --directory _site
```

第一条画两张分享图，几把工具可以一起写。打开 `http://127.0.0.1:8000/toolplace/cable-stripper/` 和中文页，电脑和手机宽度都看：名称、署名、许可、链接、数字，拖动图片，转动 3D 模型。

提交前看一遍改动的文件，里面不能有邮件和附件。推送到预览分支，只有它会生成预览站。预览分支有自己的提交，直接推送会被拒绝，也不强推；下面第二行把当前提交的内容放成预览分支上的一个新提交，不改动当前分支：

```powershell
git fetch origin
git push origin "$(git commit-tree 'HEAD^{tree}' -p origin/codex/cloudflare-20261011 -p HEAD -m 'Preview: cable-stripper'):refs/heads/codex/cloudflare-20261011"
```

把 `https://codex-cloudflare-20261011.xilume.pages.dev/zh-cn/toolplace/cable-stripper/`（英文去掉 `zh-cn/`）用“页面可以看了”发给对方。对方同意以后合并到 `main`，打开正式页面核对，发“页面已上线”，更新 `docs/WEBSITE_STATUS.md`。

## 只有视频，或者拍不出来

**只有视频。** 下载视频，在 `https://xilume.co/toolplace/publish/scan/` 打开它，生成模型，在模型上点出夹持位置和工作部位，保存模型（GLB）。再点“复制填好的内容”，粘贴到存好的邮件末尾。然后从第 1 步开始，给出邮件和 `.glb`。视频只在自己的电脑上处理，不会上传。

**拍不出来。** 钢制、反光、白色或灰色的部分和纸太像，页面会拒绝，或者模型缺一块。我们用同一段视频也做不出更好的。请对方二选一：给这些部分贴满彩色哑光胶带再拍一圈，胶带的颜色会留在商品图上；或者发来 3D 文件。3 mm 以下的细丝和细杆只能用 3D 文件。两样都没有，先不上架。工具太长、伸到纸外面的，请对方沿纸的对角线斜着放，再拍一圈。

不用电的工具用 3D 文件时，要写出夹持位置和工作部位：`--grip 0.05,0,0.01 --work -0.12,0,0.004`。这是 3D 文件里的坐标，单位换成米。先不写，屏幕上会说明文件的范围。

## 修改与下架

```sh
python scripts/add-design.py --update cable-stripper D:\mail\part-v2.stl     # 换 3D 文件，也可以给新的邮件
python scripts/add-design.py --update cable-stripper --mass 390g             # 只改数字
python scripts/add-design.py --remove cable-stripper                         # 下架
```

`page.json` 里手写的文字保留。要改就直接改这个文件，改完先运行 `python scripts/add-design.py --update cable-stripper`，公开数据里的版次和日期才会跟着变。换了 3D 文件，看屏幕上 Read this 一段：工作部位和平衡点可能要重新问。之后都从第 4 步的命令继续，下架的从 `python scripts/build-toolplace.py` 开始。下架后编号不再使用，原地址只留一句“已下架”。有人指出一把工具不安全或是抄来的，一个工作日内回复，核实后下架。

所有图片都可以随时重拍，光、角度和比例不变，我们自己的工具也用这一条：`node scripts/scan/cover.cjs --out images/toolplace/tools images/toolplace/tools/cable-stripper.glb`

## 我们自己的工具

编号、地址和页面都不变，只改 `scripts/toolplace/catalog.json` 里那一行，再从第 4 步的命令继续：

- **往前走一步**：`status` 从 `planned` 改成 `soon` 或 `available`，`by` 从 `null` 改成 `"xilume"`，`changed` 写当天。实物做出来以前不改
- **不用电的**：加上量出来的 `"mass_kg": 0.085`、`"size_mm": [320, 82, 38]`（放在 A4 纸上的长、宽、高）、`"reach_mm": 268`（夹持位置到工作部位）
- **用电的**：先把量出来的数据写进 `toolif/tools.js`，用 `scripts/sample-shapes.mjs` 生成 `toolif/shapes.js`，再在那一行写 `key`。缺什么，生成器会说
- **图片换成实物的**：用同一个程序，`node scripts/scan/bring.cjs D:\work\whisk.glb --slug whisk --level 0`，用电的写 `--level 2`

规划中的工具被别人做出来了：新工具有自己的编号和地址，规划中的那一把下架。删掉 `catalog.json` 里那一行、它的四个图片文件、两张分享图和中英文两个页面文件夹，在 `_redirects` 里把旧地址转到新工具，写法照文件里已有的。

## 回信

方括号里的内容每次替换。不写销量，不替对方承诺，价格和交期只写对方给出的。

### 工具已收到 / Tool received

> [称呼] 你好，
> [工具名] 收到了，资料齐全。我们做好商品页以后发给你看，你同意以后再上架。佣金 0%，没有上架费。[有人订购时，由你制作和发货吗？]
> 熙联迈 ToolPlace · contact@xilume.co

> Hello [name],
> We have received [tool name], and nothing is missing. We make its page and send it to you, and we publish it after you agree. The commission is 0% and there is no listing fee. [When somebody orders it, do you build and ship it?]
> Xilume ToolPlace · contact@xilume.co

### 这把工具暂时不能上架 / We cannot list this yet

> [称呼] 你好，
> 谢谢你发来 [工具名]。上架之前还需要你补充：
> [屏幕上的中文，一条一行]
> 不清楚的地方我们先问你，不会替你填。回这封邮件就可以，我们一个工作日内再看。佣金 0%，没有上架费。
> 熙联迈 ToolPlace · contact@xilume.co

> Hello [name],
> Thank you for sending [tool name]. Before we can list it, we need a few things from you:
> [the English lines from the screen, one below the other]
> Where something is unclear we ask you and do not fill it in for you. Please reply to this email, and we look again within one working day. The commission is 0% and there is no listing fee.
> Xilume ToolPlace · contact@xilume.co

### 拍不出来的工具 / A tool that cannot be filmed as it is

> [称呼] 你好，
> 谢谢你发来 [工具名]。它的 [刀面] 和白纸太像，从视频里分不出轮廓，所以模型缺了一块。请二选一：
> - 给 [刀面] 贴满一层彩色哑光胶带，照页面上的拍法再拍一圈。胶带的颜色会出现在商品图上
> - 你有这把工具的 3D 文件的话，附在回信里：STL、OBJ、3MF 或 GLB
> 回这封邮件就可以，我们一个工作日内再看。
> 熙联迈 ToolPlace · contact@xilume.co

> Hello [name],
> Thank you for sending [tool name]. Its [blade] looks too much like the white paper, so its outline cannot be found in the video and a part of the model is missing. Please choose one of two ways:
> - Cover the [blade] completely with coloured matte tape and film once around it again, as the page describes. The colour of the tape will show in the picture of the tool.
> - If you have a 3D file of the tool, attach it to your reply: STL, OBJ, 3MF or GLB.
> Please reply to this email, and we look again within one working day.
> Xilume ToolPlace · contact@xilume.co

### 这把工具不能上架 / We do not list this tool

> [称呼] 你好，
> 谢谢你发来 [工具名]。ToolPlace 不收武器和抄袭的设计。[这把工具属于武器。/ 这把工具和 [原设计的链接] 相同，我们没有看到你可以公开它。]所以它不能上架。规则在 https://xilume.co/zh-cn/toolplace/policy/ 。如果我们看错了，请回这封邮件说明。
> 熙联迈 ToolPlace · contact@xilume.co

> Hello [name],
> Thank you for sending [tool name]. ToolPlace does not list weapons or copied designs. [This tool is a weapon. / This tool is the same as [link to the original], and we have not seen that you may publish it.] So we do not list it. The rules are at https://xilume.co/toolplace/policy/ . If we are wrong, please reply to this email and tell us why.
> Xilume ToolPlace · contact@xilume.co

### 页面可以看了 / Your page is ready to look at

> [称呼] 你好，
> [工具名] 的商品页做好了，还没有公开：[预览地址]。请看名称、说明、署名、许可、链接和数字是否正确。图片和 3D 模型由你发来的文件生成。页面写明设计和数据由你给出。
> 你回复同意以后我们再上架，要改的地方直接告诉我们。
> 熙联迈 ToolPlace · contact@xilume.co

> Hello [name],
> The page for [tool name] is ready and not public yet: [preview address]. Please check the name, the text, the name you are shown under, the licence, the link and the numbers. The pictures and the 3D model are made from the file you sent. The page states that the design and the numbers come from you.
> We publish it after you agree. Tell us what to change.
> Xilume ToolPlace · contact@xilume.co

### 页面已上线 / Your page is live

> [称呼] 你好，
> [工具名] 已经在商城里：https://xilume.co/zh-cn/toolplace/[slug]/ ，编号 [TP-2001]。有人订购时，我们写邮件告诉你数量，向你要价格和交期。要修改或下架，回这封邮件即可。
> 熙联迈 ToolPlace · contact@xilume.co

> Hello [name],
> [Tool name] is in the shop: https://xilume.co/toolplace/[slug]/ , item number [TP-2001]. When somebody orders it, we write to you with the quantity and ask for your price and delivery time. To change the page or take it down, reply to this email.
> Xilume ToolPlace · contact@xilume.co

### 有人订购你的工具 / An order for your tool

> [称呼] 你好，
> 有人在 ToolPlace 上订购 [工具名]（[TP-2001]）× [数量]，机械臂是 [型号]。请今天回复：单价和币种，交期，由谁制作和发货，报价有效到哪一天。熙联迈不收佣金，你给的价格就是我们转告买方的价格。
> 熙联迈 ToolPlace · contact@xilume.co

> Hello [name],
> Somebody has ordered [quantity] × [tool name] ([TP-2001]) on ToolPlace, for a [model of the arm]. Please tell us today: the price per piece with its currency, the delivery time, who builds and ships it, and until when the quote is valid. Xilume takes no commission: the price you give is the price we pass on.
> Xilume ToolPlace · contact@xilume.co

### 订单的价格和交期 / Price and delivery for your order

买方只发来机械臂、底座、工具和邮箱。页面上答应的是一个工作日内逐项回复，能报价的写明价格和交期。即将推出和规划中的，也各写一行。页面还说了几件事由这封回信讲清楚，所以下面每一行都不能少：Basalt 的质量；机器人一侧的 ToolIF 程序在这款机械臂上怎么做；哪些工具需要从机械臂外面接 24 V 线；底座页的供电或总线写着“需要外接电缆”的，这根电缆怎么接。机械臂是“先装转接板”的，一定要写转接板那一行，数量和 Basalt 相同：没有它，Basalt 装不到这款机械臂上。末端电压不是 24 V 的，写明不要把它接到 Basalt，末端空着的接头要盖好。法兰“待确认”的，加上方括号里的问题。提供方当天没有给出价格，也在一个工作日内回信：写上已经有的价格，说明哪一把还在等，哪一天给出。

> 你好，
> 你的订单收到了，机械臂是 [型号]：
> [Basalt] × [数量]　价格：[金额与币种]　交期：[日期或天数]　质量：[千克]
> [B601 转接板] × [和 Basalt 相同的数量]　即将推出。[什么时候发货；没有定的，写“可以发货的时候我们写信告诉你”] Basalt 要装在转接板上。
> [TP-2001 工具名] × [数量]　价格：[金额与币种]　交期：[日期或天数]　由 [提供方] 制作
> [工具名] × [数量]　[即将推出 / 规划中]。[什么时候发货；没有定的，写“可以发货的时候我们写信告诉你”]
> 机器人一侧：[ToolIF 程序在这款机械臂上怎么做]。[Basalt 需要从机械臂外面接一根 [24 V 线 / CAN 或 RS-485 线] 到它的侧面接口：[怎么接]。][工具名] 需要从机械臂外面接一根 24 V 线。[这台机械臂的末端是 [48] V，不要接到 Basalt，Basalt 用 24 V。末端空着的接头要盖好，它可能带电。]
> 寄送和开票要用到收货的国家或地区和开票抬头，请回复告诉我们。
> 报价有效期至 [日期]。接受报价之后才付款，回这封邮件即可。[我们没有查到这台机械臂法兰的公开数据，请告诉我们螺孔的数量和孔距，或者发一张法兰的照片。][工具名] 的设计和数据由提供方给出，熙联迈没有在机械臂上运行过。
> 熙联迈 ToolPlace · contact@xilume.co

> Hello,
> We have received your order for a [model of the arm]:
> [Basalt] × [quantity]  Price: [amount and currency]  Delivery: [date or days]  Mass: [kg]
> [B601 plate] × [same quantity as Basalt]  The adapter plate is coming soon. [When it ships; if no date is set: "We write to you when it can ship."] Basalt bolts to this plate.
> [TP-2001 tool name] × [quantity]  Price: [amount and currency]  Delivery: [date or days]  Built by: [provider]
> [Tool name] × [quantity]  This tool is [coming soon / planned]. [When it ships; if no date is set: "We write to you when it can ship."]
> On the robot's side: [how the ToolIF program is done for this arm]. [Basalt needs a [24 V / CAN or RS-485] cable from outside the arm to its side port: [how it is connected].] [Tool name] needs a 24 V cable from outside the arm. [The wrist of this arm has [48] V. Do not connect it to Basalt, which runs on 24 V. Cover the connector there if it stays open: it can be live.]
> For delivery and the invoice we need your country and the name for the invoice. Please reply with both.
> The quote is valid until [date]. You pay only after you accept it; a reply to this email is enough. [We found no public figure for the flange of this arm. Please tell us the number of screw holes and the hole circle, or send a photo of the flange.] The design and the numbers of [tool name] come from its provider, and Xilume has not run it on an arm.
> Xilume ToolPlace · contact@xilume.co

### 工具厂家来信 / Mail from a manufacturer

> [称呼] 你好，
> 你的邮件收到了，我们看过产品以后一个工作日内回复。我们为 [产品] 设计和 Basalt 连接的接口，之后客户可以在 ToolPlace 上买到它，价格由你定，佣金 0%，没有上架费。[还需要：产品页面的链接或型号，数量，供电和功率，外壳能不能改。]
> 熙联迈 ToolPlace · contact@xilume.co

> Hello [name],
> Thank you for your email. We look at the product and answer within one working day. We design the interface between [product] and Basalt, and after that customers can buy it on ToolPlace. You set the price, the commission is 0% and there is no listing fee. [We still need: the product page or the model, the quantity, the supply and power, and whether the housing can be changed.]
> Xilume ToolPlace · contact@xilume.co
