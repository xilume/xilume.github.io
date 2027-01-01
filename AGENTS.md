# Xilume 官网维护规则

适用仓库：`xilume/xilume.github.io`

正式域名：`xilume.co`

整理日期：2026-09-08

## 先读与核对

先读 `README.md`、`docs/WEBSITE_CONTEXT.md`、`docs/WEBSITE_STATUS.md`，按任务查阅 `docs/WEBSITE_AUDIT.md`、Pages workflow 和相关产品资料。核对远端、分支、HEAD、最新远端状态和未提交改动。使用独立任务分支，保护已有工作；不强推、重写历史或为了匹配旧交接回退工程。

用户当次明确要求优先于旧交接记录。区分用户决定、代码事实、历史偏好、建议和待验证事项；不能假定已读过以前的 ChatGPT 对话，也不能把历史助手的完成声明当作验证证据。

2026-09-08 首轮仅做工程交接与审查，这是已完成阶段的历史边界。随后用户授权修复全部已发现的问题，并明确要求“你以后修复完要发布到xilume.co这个官网上”。本次及以后常规维护修复可在独立分支修改、测试与审查后合并并发布到 `xilume.co`，不再逐次询问发布许可。按下文的内容边界与验证流程完成工作；新的明确限制优先。

## 品牌、内容与设计

- 保持静态 HTML/CSS/JavaScript 多页面结构，英文根路由、简体中文 `zh-cn/` 共享资源。维护现有工程；不另建官网或擅自引入新框架、平台、域名及 URL 结构。
- 品牌为 Xilume / 熙联迈。设计以清晰、克制、真实工程产品和高质量素材为方向，逐批改善层级、排版、间距与移动端体验，不在每次维护时重做整站。
- 2026-12-22 起官网按一条主线讲：现在每换一种末端工具都要重新集成一次；Basalt 装在臂上，ToolIF 让机器人读懂工具，工具在 ToolPlace 上买。ToolPlace（`/toolplace/`）是机械臂工具的商城，参照立创商城和淘宝；买方一步一页：选机械臂 → 选底座 → 选工具 → 填邮箱下单，跳不过机械臂。投稿有三条路：不用电的工具（0 级，夹在 Lumi 上）放在 A4 纸上用手机绕拍一圈，用电的工具按设计教程（`/toolplace/design/`）做好再发文件，熙联迈的工程师协助设计、提供技术支持，全部免费，批量生产的工具厂家直接写信到 `contact@xilume.co`。熙联迈的工具和别人的工具用同一个商品页、同一种 A4 纸商品图、同一套字段，最多标“熙联迈官方”。`/toolplace/` 下的中英文页面由 `scripts/build-toolplace.py` 生成，不手改 HTML；中英文首页的五件电动工具一排也由它写进两行 `row of tools` 注释之间，法兰孔位墙写进一对 `flange wall` 注释之间；数据在 `scripts/toolplace/catalog.json`、`scripts/toolplace/arms.json`（只用 `scripts/import-arms.py` 写）与 `toolif/tools.js`。“支持 / 先装转接板 / 不支持 / 待确认”只说底座和机械臂，由程序按法兰算出，其中“先装转接板”只给 `scripts/toolplace/armdata.py` 的 `PLATES` 里点名的机械臂（现在是 B601 的两个版本），加机械臂之前先问用户；没有在机械臂上运行过的工具不写“能装 / 适配 / 兼容 / fits / works with”，只摆数字；“开发中 / In development”只用在以后的底座上。不放销量、收藏、评价、下载量、库存等任何假数据；机械臂数据只抄厂商公开资料并带来源，查不到的留空，页面写“未查到”；没有价格写“询价”；“开放”只用来说 ToolIF 协议和描述格式，ToolPlace 上的文件叫“公开”；每个动作在全站只有一个名字，旧叫法由 `scripts/test-pages.py` 检查；佣金与上架费写“佣金 0%，没有上架费”。别人的工具用 `scripts/add-design.py` 上架，步骤见 `docs/TOOLPLACE_LISTING.md`；日常维护见 `docs/TOOLPLACE.md`；搬走的旧地址写在根目录 `_redirects`。底座的图是渲染图，标“外观 / Views”，不写“照片”；Lumi 没有公开的外形和数据，只画一个带名字的线框。完整决定见 `docs/WEBSITE_CONTEXT.md` 的“2026-12-22 第六轮”，与第五轮冲突处以第六轮为准。
- 2026-12-29 起公司页（`/about/`）只讲熙联迈解决的问题和做事的态度。态度写成能在网站上核对的规则，每条链接到证明它的那一页；不放市场数字、收入一节、产品状态表、价值观清单、时间线和团队照片。法兰孔位墙和“支持多少款”的横条由 `python scripts/build-toolplace.py company` 写进两对注释之间，不手改。完整决定见 `docs/WEBSITE_CONTEXT.md` 的“2026-12-29 公司页”。
- 2026-12 起官网主角是机器人通用工具底座（Basalt、ToolIF、工具表格、集成），CAN FD / 串口硬件为第二条产品线。新页面使用 `<body class="xl">` 与 `xl.css`、`xl-pages.css`；旧页面保留自身样式，由同步脚本追加 `xl.css` 与 `xl-legacy.css`。文案简洁，用简单的完整短句讲清关键逻辑，不写口号式碎片句、金句和拟人化口语（如 “The tool says / 工具自己说”），标题与按钮不写“免费 / Free”（见 `docs/WEBSITE_CONTEXT.md` 的“2026-12-19 文案去 AI 味”）；不写任何防御性、临时性的字（“草案 / draft”“演示”“测试”“Rev A 设计值”“可能调整”“开发中”等；“开发中”只许用在以后的底座上），可以写“ToolIF 1.0”；不标注图片来源；协议写“开放”不写“免费”，“免费”只用于工具描述服务，以及工程师的设计协助和技术支持；只用底座外观图。CAN FD / 串口产品线对外称“调试工具”，按调试机器人的工具来讲，型号参数和价格不动。首页首屏是一部 3D 短片（`stage/`、`vendor/three/`、`home.js`）：一台有两只手臂、没有手的机器人，在五个房间里各做一件事，用电的工具由大模型发指令。短片的源码在 `scripts/stage/`，带注释；`stage/` 里是给浏览器用的打包结果，不要手改（`geo.mjs` 和 `rig.mjs` 例外，商城也在用，直接改）。动作、指令、读数、镜头和标注都写在 `scripts/stage/film.mjs` 里。改完先跑 `node scripts/build-stage.mjs`，再跑 `node scripts/test-stage.mjs`：两个文件夹要对得上；每条指令都要能在 `toolplace/<工具>/tool.json` 里查到，数值要在允许范围内；指令只属于商城里的五件电动工具；首页 `#skill` 里五件工具的原文、函数、范围和读数和 `tool.json` 一致；关节不超限；刀刃和灯不朝向观众。机器人是自己设计的外形，不写任何品牌型号。首页的每句话单独读都要是真的，供货状态只在能决定购买的地方说一次（主标题下面、海报、五件工具那一排），不在每个工具名旁边重复。底座上印官方 logo，由官方文件描出轮廓，不重画，也不印在不是熙联迈做的东西上；扣上的一秒和词到达的一瞬间，底座的接缝上画一条细蓝线。颜色只有一个意思：白或黑是工具带来的词，金色只给大模型写下的值，蓝色只给我们这一环。换工具的动作是按下、旋转 40°、抬起。首页的文案和画面规则见 `docs/WEBSITE_CONTEXT.md` 的“2026-12-30 首页重做”。
- 保留当前品牌素材。现行页头页脚使用 `images/xilume-official-wordmark.webp`，图标使用 `favicon.svg` 和 `xilume-icon-*.png`。交接中对部分旧 X/光环方案的否决不能直接套用于现行已在用素材；不自行重绘、替换 Logo 或复用旧版本。
- 不编造或凭相似型号推导产品参数、价格、供货状态、认证、兼容性、支持系统、芯片能力或公司信息。网站和 datasheet 不一致时登记冲突，核对产品版本与正式证据。
- Octant 为盒装 USB 工业通信扩展坞，XE826 为内置 USB 模块，二者不混用图片和资料；保持 Octant 的 `/products/8hub/` 路由。XL1326-A 的资料独立呈现。电池状态读取不等于充电、保护或大功率供电；不凭讨论方案宣称 PLC、EtherCAT 主站或功能安全能力。
- 保留已公开业务邮箱与电话。不主动加入个人姓名、私人地址、无依据的 Office 地址、语言/语音支持清单、制造归属或未经授权的合作背书，也不主动公开底层第三方 MCU 信息。
- 中英文自然表达，保持事实和主要入口对应。中文营销文案沿用避免句末“。”的偏好，但保留技术语法、小数、文件扩展名和必要安装限制。
- Control Center 入口沿用现有详情页名称 `Xilume CAN FD Control Center` / `熙联迈 CAN FD 控制中心`。中文页面进入现有英文 TraceBox 详情或示例时明确提示“英文”或 `EN`；不把英文品牌名当作语言提示，不凭空新增中文版或改动软件包。
- 不擅自替换公开下载包，不把测试文件放到正式路径；核对产品、版本、语言、系统架构与安装条件。

## 实施与验证

共享导航、页头、页脚、favicon、分享图（`SHARE`）、预加载规则与资源版本入口为 `scripts/sync-site-chrome.py`，动态菜单在 `site.js`；页头的语言链接由同步脚本写进 HTML，`site.js` 只给它补上查询参数和锚点。同步脚本已显式使用 UTF-8，并跳过 `_site/` 和原始交接目录；共享缓存资源改变时更新其 `VERSION` 并同步普通页面。先读脚本，再按获批任务运行和审查 diff。

使用 Python 3.12+ 和 Node.js 24，在仓库根目录按影响运行：

```sh
python scripts/build-toolplace.py
python scripts/sync-site-chrome.py
python scripts/build-sitemap.py YYYY-MM-DD /改动的前缀/
python scripts/test-site-tools.py
python scripts/test-pages.py
python scripts/test-toolplace.py
python scripts/test-designs.py
node scripts/test-mesh.mjs
node scripts/test-scan.mjs
node scripts/test-stage.mjs
node scripts/test-language-navigation.cjs
node scripts/test-contact-form.cjs
node scripts/test-shop.cjs
node scripts/test-order.cjs
node scripts/test-base.cjs
node scripts/render/datasheet.cjs --check
node --test scripts/test-stripe-prices.cjs
python scripts/build-site.py
python scripts/check-site.py _site
node --check site.js
python -m http.server 8000 --bind 127.0.0.1 --directory _site
```

前三条用于获批的 ToolPlace 页面、普通页面及共享资源维护；在仅检查任务中不要为了测试改写页面。`python3` 环境可替换命令名。构建脚本只允许替换仓库自己的 `_site/`，自定义输出须为仓库外的新目录或空目录；预览实际 artifact，打开 `http://127.0.0.1:8000/`。先确保工作区资料与视频完整，不能用本地缺省文件推断线上断链。无需引入 npm 或新框架。

每批按实际影响检查中英文页面、导航/CTA、图片与下载、canonical/hreflang/sitemap、JavaScript 错误与发布资源范围；共享修改扩大回归。视觉修改需桌面及手机宽度的实际浏览器检查和截图。工具失败时明确写“未验证”，不能以 HTTP 200 或语法检查替代交互/视觉验收。

语言切换回归覆盖查询参数、当前锚点、同页跳转及浏览器前进/后退。无中文对应的 TraceBox 页沿用中文下载总览回退，不把该页专用锚点带到总览。当前 Node 回归包含 12 项断言，不能替代实际浏览器验证。2026-09-08 已完成 1440px 桌面和 390px 手机抽样、菜单/Escape、语言 URL 与前进/后退、视频暂停检查，不能据此宣称全部页面、设备或产品内容已验收。

保留首页和 About 的中英文四页现有 `index, follow, max-image-preview:none`。这不是删除站内图片的指令；搜索缩略图、favicon、分享图和页面图片分别处理。

## 发布流程与边界

**2026-10-11 新授权：** 用户已明确同意迁移至 Cloudflare Pages Free，取代旧的仅用 GitHub Pages 约束。保留仓库、静态技术栈、正式域名和邮箱；先验证暂存站，再合并迁移改动、切换域名及正式发布链路。迁移实施见 `docs/WEBSITE_CLOUDFLARE.md`，是否已经切换以 `docs/WEBSITE_STATUS.md` 的实证为准。新站验证前不合并迁移改动或切换正式发布；不要将允许迁移误写为已经上线。

常规流程为：独立任务分支 → 修改与测试 → 审查最终 diff / PR 检查 → 合并到 `main` → 发布到 `xilume.co` → 线上验证 → 更新状态。Cloudflare Pages 使用正确仓库的 Git 集成，正式分支 `main`、迁移预览分支 `codex/cloudflare-20261011`，Framework preset 为 None，Root directory 为仓库根目录。构建命令为 `python scripts/build-site.py && python scripts/check-site.py _site`，Build output directory 为 `_site`；只发布检查后的产物，不能发布整个仓库。白名单统一维护于 `scripts/site_files.py`（2026-12-18 加入 `stage`、`vendor` 两个目录）；ES 模块用 `.mjs` 扩展名，CI 对 `_site` 里的 `.js` 与 `.mjs` 都做语法检查；新增根 CSS/JS/图标必须进入名单，新增页面同时核对中英文和 sitemap。`scripts/check-site.py` 检查实际 artifact 并拒绝维护资料；保留根 `.nojekyll` 和 `404.html`。

`.github/workflows/pages.yml` 已改为仅检查，保留 Python 3.12、Node.js 24、维护工具、语言导航、联系表单、Shop、构建产物及 JavaScript 检查，不再上传或部署 GitHub Pages。Shop 合并前必须停用旧发布链路。`push.paths-ignore` 排除 `AGENTS.md`、`README.md`、`docs/**`，仅这些维护文档变化时跳过 GitHub CI，PR 仍运行检查；Cloudflare Git 构建由 Pages 项目另行控制。迁移预览必须核对实际部署 SHA、构建日志和响应头 `X-Robots-Tag: noindex`。已有长期授权覆盖常规维护合并与发布，不需要另设逐批人工批准步骤。

**2026-09-08 GitHub Pages 发布历史：** 发布前只读 Pages API 曾确认 `build_type: legacy`，既有动态流程上传仓库根目录并提供 README 和维护脚本。已按当时授权将 Pages Source 切为 **GitHub Actions**，并于 `2026-09-08T07:53:30Z` 通过 GET 核实 `build_type: workflow`、`cname: xilume.co`、`https_enforced: true`。响应仍保留 `source: main /` 字段，生效发布类型以 `build_type` 为准，不因此切回 legacy。设置与该批修复已正式发布，生产 run `34202648965` 成功，线上 200 个发布文件可访问，6 类维护路径返回 404。完整范围和工具限制见 `docs/WEBSITE_STATUS.md`；后续仍须分别核对设置、部署和线上结果。

发布后检查实际运行、关键网页和下载，并验证 `/README.md`、`/AGENTS.md`、`/docs/WEBSITE_CONTEXT.md`、`/scripts/sync-site-chrome.py` 不再提供源文件。Logo、型号参数、价格、域名、大规模删除/重构和与任务无关的配置不在常规维护授权内，不得擅改。发布失败先定位原因并保护最后一次成功版本，不强推 main，不以重复触发代替诊断。当前迁移步骤见 `docs/WEBSITE_CLOUDFLARE.md`；`docs/WEBSITE_RELEASE.md` 保留旧 GitHub Pages 发布与回退流程。

所有仓库文件按公开资料处理，不写密码、Token、私人聊天全文、未公开客户信息或商业资料。原始交接文件夹只作本地参考，不整体提交。

## 每轮收尾

**表单现在打开一封写好的邮件（2027-01-01 起，过渡）。** `formsubmit.co` 的域名被停用，下面两段写的原生 POST、验证码、自动回复和“已发出”页面暂时用不上。在用户选定新的接收方式以前，照 `docs/WEBSITE_CONTACT.md` 第一节维护：收件人仍然固定是 `contact@xilume.co`，没有脚本把访客填的内容发给任何人，页面不说“已发出”，后路仍是“复制填好的内容”。不得自行换成别的表单服务：那会把访客的内容交给另一家公司，要用户先同意。

订单（`/toolplace/order/`）、底座通知（`/toolplace/base/`）、发布工具（`/toolplace/publish/scan/`、`/toolplace/publish/files/`）与集成咨询（`/integration/`）表单遵守同一套 Contact 规则：固定发往 `contact@xilume.co`、原生 POST、验证码与自动回复、不用 AJAX，不得改成由脚本提交。验证完成后由 `_next` 回到本站 `noindex` 的“已发出”页面，页面不声称邮件已送达。每个表单都留一条后路：验证页面打不开时，访客可以复制填好的内容改用邮件发送（`site.js` 的 `data-copy-form`）。订单只问一个邮箱，不加别的必填项。扫描用的视频和发布页读取的模型文件不上传，文件名也不发送。发布表单里的“你的单价和币种”只给我们报价用，不进仓库，也不上页面。

Contact 表单维护：中英文页面共用 `contact/contact.js` 和 `contact/contact.css`，收件人固定为公开业务邮箱 `contact@xilume.co`，不改为私人邮箱。用户于 2026-09-08 授权“一个工作日内回复”的承诺；邮箱与问题必填、姓名选填，保持低门槛，不无故增加必填公司、电话或采购规模。自 2026-09-25 起采用 FormSubmit 原生 POST、启用 reCAPTCHA 和 `_autoresponse`；供应商自动回复不支持 AJAX，不得恢复 AJAX 提交或关闭验证码；收件人激活、接口接受、实际收件和线上提交须分别记录。禁止仅凭 HTTP 200、字符串真假值或激活提示声称发送成功；失败保留内容，不自动重试，不记录访客输入或 URL 查询。维护细节与供应商限制见 `docs/WEBSITE_CONTACT.md`。

更新 `docs/WEBSITE_STATUS.md`。新的已确认长期决定写入 `docs/WEBSITE_CONTEXT.md`，标明日期、来源；必要时更新本文件。分别报告已修改、已测试、已推送、已部署、已线上验证，以及未完成项和下一步。代码修改、本地通过、历史部署成功、本轮正式上线不得混为一谈。

“长期维护”包括每次常规修复通过测试后发布并验证；没有创建定时巡检或无人值守后台任务，也不承诺在未运行的会话中持续工作。
