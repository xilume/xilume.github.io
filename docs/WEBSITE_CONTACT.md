# 快捷联系表单维护

日期：2027-01-01

## 2027-01-01 表单打开一封写好的邮件（过渡）

**原因。** 域名 `formsubmit.co` 从 2026-12-30 14:39:30 UTC 起被停用（状态 `client hold`，由域名注册商设置，查不到地址），全站 14 个表单都打不开验证页面。服务商没有说明原因，也没有说什么时候恢复。这段时间里访客提交的内容没有到达服务商，找不回来。

**现在怎么发。** 点了按钮，访客自己的邮件程序里打开一封写好的邮件：收件人、主题和正文都填好了，访客点“发送”。没有脚本把内容发给任何人，访客按下邮件程序里的“发送”以前，我们什么都收不到。按钮下面出现一行字，说明还差哪一步；有文件要附的也写出来，网页保存的模型写出文件名，别的只写“3D 文件”。没有邮件程序的访客点旁边的“复制填好的内容”，用网页邮箱发到 `contact@xilume.co`。

| 表单 | 英文主题 | 中文主题 |
| --- | --- | --- |
| `/contact/` | `Xilume website enquiry` | `熙联迈网站咨询` |
| `/integration/` | `Basalt integration enquiry` | `Basalt 集成咨询` |
| `/toolif/describe/` | `ToolIF tool form` | `ToolIF 工具表格` |
| `/toolplace/order/` | `ToolPlace order` | `ToolPlace 订单` |
| `/toolplace/base/` | `ToolPlace: tell me when there is a base` | `ToolPlace：有底座时通知我` |
| `/toolplace/publish/scan/` | `ToolPlace tool, no electricity` | `ToolPlace 不用电的工具` |
| `/toolplace/publish/files/` | `ToolPlace design` | `ToolPlace 工具设计` |

- 每个表单的 `action` 是 `mailto:contact@xilume.co?subject=…`。六个手写页面直接写在页面里，ToolPlace 的由 `scripts/toolplace/forms.py` 的 `opens()` 生成
- `site.js` 的 `XLMail(form, file)` 拼正文并打开邮件，`toolplace/forms.js` 和 `contact/contact.js` 调用它。正文和“复制填好的内容”是同一份：页面上看得见的名称、访客填的内容和单位。复制出来的最前面多两行，收件人和主题
- 按钮下面的小字分两半。前半句（`data-before`）说点了会怎样，点过以后不显示，填错时又出现（`xl.css`）；后半句说没有打开邮件时怎么办，一直看得见
- Windows 上的 Chrome 和 Firefox 打不开超过约 2,000 个字符的邮件地址。内容更长时，网页把它复制到剪贴板，打开的邮件里写着“把复制好的内容粘贴在这里，再发送”。别的系统上限是 16,000
- 扫描页每次保存模型，文件名都带上当时的时刻（`刮板-143056.glb`）：同名的第二个文件会被浏览器改名，访客就会附上旧的那个。邮件里的“模型文件”（`Model file`）一行写着该附哪一个
- 隐藏字段 `tool_json` 在邮件里叫“商品页数据”（`Data for the product page`）。`scripts/add-design.py` 能读表单邮件，也能读访客转发或者带签名的邮件
- 一秒之内点两次按钮只打开一封邮件。网页不知道访客有没有真的发出去，所以不显示“已发出”，也不清空订单；`/contact/sent/`、`/toolplace/order/sent/`、`/toolplace/base/sent/`、`/toolplace/publish/sent/` 这几页还在，现在没有表单通到那里，上面也不再承诺确认邮件
- 不再有验证码，也没有自动回信。自动回信的原文在提交 `aa0f4a2e` 里的各个表单中（隐藏字段 `_autoresponse`）；订单的那一封请客户写明送到哪个国家、发票抬头写什么。人工回信时照着写

**怎样换回来。** 这次改动是单独一个提交，标题是“The forms open an email that is ready to send”。服务商恢复以后，用 `git revert` 撤回它，换一个新的 `VERSION`（`scripts/sync-site-chrome.py`），再重新生成页面，就回到下面写的做法。要换成自己域名上的接收程序，也从那里改起：每个表单的 `action`、隐藏字段、按钮下面的小字和对应的测试。

**没有试过的。** 没有在真的邮件程序里发出过一封，也没有在真手机上试过。试的是 Chrome 里打开的地址、主题和正文，中英文、电脑和手机的宽度都试过。

下面各节写的是 FormSubmit 的做法，从 2026-12-30 起不再适用，恢复时用得上。

## 2026-12-22 新表单与“已发出”页面

全站有这些表单，规则相同：固定发往 `contact@xilume.co`、原生 POST 到 FormSubmit、`_captcha=true`、`_autoresponse` 开启、不用 AJAX、不自动重试、失败时保留访客写的内容。

| 页面 | 用途 | 脚本 | 验证完成后回到 |
| --- | --- | --- | --- |
| `/contact/` | 一般咨询、调试工具价格 | `contact/contact.js` | `/contact/sent/` |
| `/integration/` | 做机械臂的团队咨询集成 | `integration/integration.js`、`toolplace/forms.js` | `/contact/sent/` |
| `/toolplace/order/` | 下单，只问一个邮箱 | `toolplace/order.js` | `/toolplace/order/sent/` |
| `/toolif/describe/` | 请熙联迈写一份 ToolIF 描述 | `toolif/describe/describe.js` | `/contact/sent/` |
| `/toolplace/base/` | Basalt 不支持这款机械臂时，有底座就通知我 | `toolplace/base.js` | `/toolplace/base/sent/` |
| `/toolplace/publish/scan/` | 发布不用电的工具 | `toolplace/scan-page.js` | `/toolplace/publish/sent/` |
| `/toolplace/publish/files/` | 发布用电的工具 | `toolplace/files.js`、`toolplace/drop.mjs` | `/toolplace/publish/sent/` |

中文页面各自对应 `zh-cn/` 下的同名地址。ToolPlace 的表单标记由 `scripts/toolplace/forms.py` 生成。

- `_next` 是 FormSubmit 文档列出的字段：访客完成验证码后，服务商把浏览器带回这个地址。值必须是完整的 `https://xilume.co/...` 地址，写错会让访客停在错误页，`scripts/test-toolplace.py` 检查目标页面存在
- “已发出”页面 `noindex, follow`，不进 sitemap。它们只说明下一步会发生什么，不声称邮件已送达；直接输入地址打开时，文字同样成立
- 每个表单都有一条后路：验证页面打不开时，访客点“复制填好的内容”，把内容用邮件发到 `contact@xilume.co`。按钮是 `data-copy-form`，由 `site.js` 处理；复制的是页面上看得见的标签和填写的内容。FormSubmit 的验证码来自 Google，在中国大陆的网络下可能打不开，这条后路主要为此准备
- 每个表单下面的隐私说明链接到规则页的“你的数据”（`/toolplace/policy/#data`）和 FormSubmit 自己的政策
- 订单（机械臂、底座、工具）存在访客自己的浏览器里，键名 `xl-order`，由 `site.js` 的 `XLOrder` 读写。只有访客提交表单时，内容才随表单发出：主题 `ToolPlace order`，字段 Robot arm、Base、Tools、email。“订单已提交”页面只有看到本机的标记（`sessionStorage` 里的 `xl-sent`，发送时由 `toolplace/forms.js` 写下）才清空工具，机械臂和底座留着；直接输入地址打开时什么都不改
- 底座通知只问一个邮箱，附带访客选的机械臂和法兰（字段 Robot arm、Flange、email）。规则页写明邮箱只用于这一件事。它有自己的“已提交”页，因为一般咨询的“已发出”页承诺一个工作日内回复，对底座通知不成立
- 集成咨询的字段是 arm、message、email、name，隐藏字段 `arm_data` 带着访客在机械臂库里选中的那一行；只有 email 必填
- ToolIF 描述表单从上到下是：工具做什么、六行工具卡、质量和尺寸、工作部位、控制项、读数、供电。只有工具名称和邮箱必填，隐藏字段 `description` 是页面拼好的描述
- 扫描用的视频和发布页读取的模型文件不上传，文件名也不写进表单；表单里只有从文件量出的尺寸和访客自己填的内容。隐藏字段 `tool_json` 带着同样的内容，供 `scripts/add-design.py` 直接使用
- 扫描页有一个选填的“实际高度”（`real_height_mm`，单位 mm），模型生成后才显示：平的工具扫出来偏厚。填了以后，卡片、`tool_json` 和保存的 GLB 都用这个高度；保存之后再改高度，要重新保存一次才能发送。超过量出高度两倍的数字不接受
- 两个发布表单里带单位的数字（尺寸、质量、平衡点、下压力、电流）由 `toolplace/files.js` 的 `XLBring.measure` 统一读取：认得同类的别的单位（12 cm、420 g、500 mA）、千分位和小数逗号，访客离开字段时按字段自己的单位写回去；读不懂的在字段下面说明，改好以后才能发送。字段名以单位结尾，例如 `size_x_mm`、`mass_kg`，新增字段照此命名
- 发布用电工具的页面有一个选填的“你的单价和币种”（`price_each`）：只随邮件发给我们，用来报价。它不写进 `tool_json`，`scripts/add-design.py` 只把它列为一条提醒，不存进公开仓库，也不显示在任何页面上
- 点了发送之后，15 秒内没有打开验证页面，按钮会恢复，页面内容不变，访客可以再发一次；页面不自动重试。这一步和从验证页面返回时相同，由 `toolplace/forms.js` 在表单上发出 `xl-ready` 事件，`scan-page.js` 与 `files.js` 据此恢复停用的空字段
- “已发出”页按 `sessionStorage` 里的 `xl-sent-tool` 显示下一步：`scan` 请访客回信附上模型，`scan-link` 表示表单里给了视频链接、没有自己的模型，不用再发文件，`files` 是用电的工具
- 发送按钮下面只有两行：怎么发送（含“复制填好的内容”），以及数据怎么处理。表单里没有预先选好的答案

**激活：** FormSubmit 按来源页面激活。2026-09 首次上线时，`https://xilume.co/contact/` 的第一次真实提交需要在业务邮箱里另点一次激活邮件。新的来源页面（`/toolplace/order/`、`/toolplace/base/`、`/toolplace/publish/scan/`、`/toolplace/publish/files/`、`/integration/` 及中文页）第一次真实提交很可能同样需要激活，激活前的提交由服务商保留 30 天。上线后请用真实来源各提交一次并在业务邮箱确认；没有做过这一步之前，不要写“已实收”。

## 2026-10-11 正式来源实收

用户明确批准一次英文迁移测试询单及对应自动确认，并亲自在本机完成验证码。17:10 PDT，业务邮箱 Inbox 收到带唯一标记的询单；Gmail 收到供应商自动确认但将其归入 Spam。确认邮件原始头的 Reply-To 为 `contact@xilume.co`，供应商发送域 SPF / DKIM / DMARC pass；这不等于业务域直接外发已测试或所有客户的普通收件箱投递均可靠

此次实测仅提交一次，未追加邮件、修改分类或过滤规则。正式域名当时仍提供旧托管内容，Cloudflare Pages 自定义域名待委派激活，因此实收验证与新托管切换分别记录。未验证中文真实提交、业务直接外发与询单原始 Reply-To，详细边界见 STATUS

17:30 PDT 正式官网已迁至 Cloudflare Pages，双语表单的端点、原生 POST、验证码、自动确认内容与各自固定 `_url` 均已从实际新托管核对。切换保持原正式来源与服务配置，未重复发送邮件；此前的实际收件证据不扩大为切换后的第二次送达实测

## 目的与页面

让首次询价、选型和技术问题可直接在网页提交。中英文页面为 `contact/index.html` 与 `zh-cn/contact/index.html`，共用 `contact/contact.css`、`contact/contact.js`。保留既有导航、Logo、SEO 和资源链接；不改动产品事实和价格。

邮箱、问题必填；姓名选填；咨询类型默认价格，可选选型、支持或其他。无需账户、公司名称、电话、完整项目介绍或附件。“一个工作日内回复”来自用户明确要求，不是实现者推定。实际履约由工作人员处理业务邮箱。

设计参考 [Linear 联系页](https://linear.app/contact) 的目的清晰和紧凑入口、[Stripe 销售联系页](https://stripe.com/en-ca/contact/sales) 的表单层级与回复预期，采用 Xilume 现有蓝色和品牌素材创作。没有复制对方品牌、插图或较长的企业信息收集流程。

## 收件与数据

- 唯一目的地址：`contact@xilume.co`；不设置私人地址、CC 或 BCC
- 原生 POST：`https://formsubmit.co/contact@xilume.co`
- 使用原生表单导航；不再调用 AJAX 接口，因为它不支持自动确认邮件
- 表单值：`email`、`name`、`message`、`topic`；隐藏字段包含语言、固定公开来源页、主题、table 模板、验证码开关、用户提供的确认文案和蜜罐
- 从设计教程点“联系工程师”会打开 `/contact/?product=tool-design`：主题选好“设计协助”（`topic=design`），问题框里有一句话和三行待填的内容，访客可以随意改。由 `shop/contact-prefill.js` 填写，只认这一个地址，不读地址里的其他内容
- 使用手册和 ToolIF 页里问主机程序的链接都打开 `/contact/?product=host-program`：主题选好“集成”（`topic=selection`），问题框里有一句话和三行待填的内容。同一个文件填写，规则和上一条相同
- “你的信息”和“关于哪方面”两组用 `role="group"` 加 `aria-labelledby`，不用 `fieldset`：Safari 不把浮动的 `legend` 排进网格，标题会压住边线。复制的内容里，一组选项的名称取自它的 `legend`、`aria-labelledby` 或 `aria-label`（`site.js`），`scripts/test-pages.py` 检查每组选项都有名称
- `email` 作为可回复地址；没有客户端密钥、邮件密码或 SMTP 凭据
- 仅在提交时发送；不把输入存进 localStorage、日志、分析事件或仓库；唯一的例外在订单页：点语言链接时，邮箱放进本标签页的 sessionStorage，另一种语言的页面打开后读一次就删掉；提交 payload 与固定 `_url` 不携带访问 URL 的 query/hash。浏览器自行发送的 Referer 头不属于离线测试已验证的字段
- 页面说明通过 FormSubmit 发送并链接其 [隐私政策](https://formsubmit.co/privacy.pdf)

按 [FormSubmit 文档](https://formsubmit.co/documentation) 和 [帮助](https://formsubmit.co/help)，首次需要收件人激活；未激活提交保留 30 天，激活后补投，服务亦提供 30 天提交归档。不要宣称服务不存储。AJAX 不支持自动回复；网页显示成功不等于自动给客户发送确认邮件。

明确设置 `_captcha=true` 和 `_autoresponse`。中英文页面均使用用户在 2026-09-25 提供的英文确认文案；2026-12-29 只改了两处：正文写明一个工作日内回复，主题用英式拼写 enquiry。段落换行通过 HTML 字符引用保存在隐藏字段里；移除粘贴时的 Markdown 反斜线与链接语法，保留邮件内容。确认邮件由 FormSubmit 服务生成，不能声称由 Dynadot 发出或自定义了服务端 From/Subject。配置变更后须实收核验；本次单次实收及 Spam / 自动确认 Reply-To 证据见上方；供应商文档没有单独的 autoresponse Reply-To 设置。

## 交互与验证

2026-09-25 改为浏览器原生 POST，保留邮箱/问题校验、空白修整和蜜罐拦截。有效表单不调用 preventDefault，不 fetch，不清空输入，不提前显示成功，也不自动重试；浏览器打开服务商页面完成验证码与提交，供应商处理后显示提交结果。无 JavaScript 时使用相同原生表单和隐藏配置。没有实现自定义成功页或恢复旧 AJAX 流程。

`node scripts/test-contact-form.cjs` 执行完整脚本的离线最小 DOM 测试，当前 8 个场景覆盖中英文原生提交、自动回复/验证码参数、必填与空白校验、蜜罐、可选姓名、内容保留、不支持 fetch 的环境和来源 URL 隐私。旧 AJAX 响应/超时测试随 AJAX 实现移除。离线测试不发送邮件，不能证明实际收件。

每次相关改动检查中英文、键盘与提交方式。两页 Contact JS 版本为 `20260925-autoreply1`，CSS 版本保持。最新浏览器/部署验证状态见 STATUS。

## 2026-09-08 历史验证（旧 AJAX 实现）

2026-09-08 首次脚本请求遭服务 Cloudflare 403；未在该路径重复请求。正常浏览器的本地预览表单提交进入待激活分支，用户随后确认已激活；之后本地中文真实表单显示服务已接受，字段清空、按钮恢复且控制台无错误。正式来源随后另经激活，并在官网实际提交显示已被服务接受。没有读取私人邮件内容或验证邮箱转发规则。实际 inbox 投递、跨浏览器、无 JS 托管页和验证码挑战不在此已验证结论内。发布和线上实际提交以 STATUS 最新记录为准。

## 后续故障处理

首次上线需在真实正式域名验证激活状态：本次本地来源在用户激活后可以提交，但 `https://xilume.co/contact/` 的首次实际提交仍返回激活提示；用户确认最新官网来源激活后，正式站真实提交成功。不要把隐藏 `_url` 设置为正式地址或本地预览成功，当作正式站来源已启用的证据。

先区分页面未加载、输入校验、请求未确认、服务未激活、服务已接受但业务邮箱未收到、工作人员尚未回复。不要把浏览器成功提示等同所有环节成功。收件地址或供应商改变时重新验证激活和真实提交，不擅自改私人邮箱作为备用收件人。API 响应格式变化时保守失败并保留用户输入；避免从供应商响应渲染 HTML。服务中断期间保留可点击邮件和电话入口。
