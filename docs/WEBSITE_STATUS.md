# Xilume 官网维护状态

## 2026-12-22 第六轮：ToolPlace 改成商城（正式上线已验证）

- 用户要求：第五轮的 ToolPlace 看起来不像商城，页面挤在一起，机械臂可以跳过，机械臂对照表太小，工具页太精细。改成像立创商城、淘宝那样的商城：先选机械臂，再选底座，再选工具，一步一页，最后只填邮箱；规划中的工具也先放上去；机械臂库尽量覆盖市面上的型号，不支持的写“暂不支持”；熙联迈的工具和别人的工具完全同样对待。随后更正：A4 纸扫描只用于不用电、夹在 Lumi 上的工具；用电的工具要有设计教程；批量生产的工具厂家直接写信。长期决定见 `docs/WEBSITE_CONTEXT.md` 的“2026-12-22 第六轮”一节。基线 main `4a6f6e2`，分支 `feat/toolplace`，2026-12-29 上线
- 已修改：
  - 商城 `/toolplace/`（中英文）：搜索、用途、用电、状态、质量筛选与排序，卡片和列表两种看法，40 把工具（5 把即将推出，35 把规划中），每把工具同一种商品卡和同一个商品页，右侧购物车画出机械臂、Basalt、Lumi 和工具的上下关系
  - 机械臂库 `/toolplace/arms/`：185 家厂商的 4598 款机械臂，数据只抄厂商公开资料并附来源；515 款支持 Basalt，2 款先装转接板，1548 款没有查到法兰的完整公开数据、标“待确认”，2533 款暂不支持；每家厂商一页完整对照表；提供 `arms.json` 与 `arms.csv` 下载
  - 底座 `/toolplace/base/`、订单 `/toolplace/order/`（只问邮箱）、发布工具的三条路 `/toolplace/publish/`、A4 纸扫描 `/toolplace/publish/scan/`（在浏览器里把手机视频变成粗略 3D 模型，视频不上传）、发送设计 `/toolplace/publish/files/`、设计教程 `/toolplace/design/`、工具厂家 `/toolplace/suppliers/`；使用手册与规则改写
  - 旧地址 `/toolplace/briefs/`、`/toolplace/request/` 等 12 个用根目录的 `_redirects` 转到新页面
  - 首页、公司、Basalt、ToolIF、集成方案里关于 ToolPlace 的部分，导航与页脚；每个页面自己的分享图
  - 工程：页面由 `scripts/build-toolplace.py` 生成（15 组页面加首页商品卡），数据在 `scripts/toolplace/`；机械臂数据用 `scripts/import-arms.py` 写入；数据手册 PDF 由 `scripts/render/datasheet.cjs` 生成；商品图由 `scripts/scan/` 生成；A4 纸扫描在 `toolplace/scan/`，不用第三方库；新增测试 `test-order.cjs`、`test-base.cjs`、`test-scan.mjs`；共享资源版本 `20261229-shop`
  - 规划中的工具的商品图不带任何参数，由 `scripts/test-toolplace.py` 检查
- 本地测试：15 项检查全部通过：维护工具 18 项、页面规则、上架工具、ToolPlace 68 项、语言切换 12 项断言、联系表单 30 项、调试工具商店 26 项、Stripe 价格、读模型 51 项、订单与搜索 63 项、底座 9 项、A4 扫描 19 项、数据手册 10 份、构建产物（1408 个文件、561 个网页、535 个可收录页面、62751 处本地引用）、脚本语法。全部提交内容查过一遍，没有私人信息
- 实际本地浏览器：Chrome，中英文，320 到 1920 px。68 个页面的 5508 种宽度没有横向滚动，也没有被切掉的字；四步下单用鼠标、触屏和键盘各走过一遍；订单与对照表打印成 PDF 看过；每次发布前后都有独立检查员复查，查到的问题已修复。测试时没有提交任何表单
- 已合并：第一次上线 main `d84b325`；补回图片 main `bfdea64`；按复查意见修改 main `dc312ce`；最后一轮复查的修改 main `cdeca3d`；线上验收以后的修改 main `64052df`；补上漏收的机械臂、设计教程写明工程师协助 main `af8323d`；重写公司页、再补 34 款机械臂 main `ba9eb2b`；B601 先装转接板 main `c4b32d0`。都是快进推送，没有强推
- 已部署：Cloudflare Pages `06f04dbe-814a-4786-8ea8-4e142b6ab76e`，2026-12-29T10:28:36Z（北京时间 18:28）；`6ba47340-3bc4-4c1a-bbbf-e08e469c576b`，2026-12-29T11:18:04Z（北京时间 19:18）；`34d3df81-524c-4cb9-84fa-91ce517d6b4b`，2026-12-29T13:51:31Z（北京时间 21:51）；`efe12346-c9e9-4114-8c4b-47747478968f`，2026-12-29T15:18:36Z（北京时间 23:18）；`899fde47-b0d3-44b0-b93b-169d146a6d67`，2026-12-29T17:15:48Z（北京时间 12 月 30 日 01:15）；`49c80a93-8ce9-4aeb-a5e4-76f85f3690a6`，2026-12-29T18:59:14Z（北京时间 12 月 30 日 02:59）；`05d33fc0-01a6-4b8b-b0dd-48d8c8b5f731`，2026-12-29T20:49:08Z（北京时间 12 月 30 日 04:49）；`f43b022f-720a-4d61-b293-32f955bff1ec`，2026-12-30T12:56:11Z（北京时间 20:56）
- 已线上验证：每次发布后把线上的全部文件和构建产物逐个比对，一致（`/_redirects` 按设计返回 404）；12 个维护地址返回 404；`https://xilume.co` 上的浏览器检查全部通过；旧地址 301 转到新页面；sitemap、robots、`arms.csv` 正常；main 的 GitHub 检查成功（最近一次：[main CI](https://github.com/xilume/xilume.github.io/actions/runs/52754183477)）
- 出过的错误：第一次上线时误删了 24 张图片，文件名由脚本拼出来，检查以为没人用。ToolIF 页四把工具和首页网络图的图片因此缺了约 50 分钟（18:28 到 19:18）。图片已恢复，`scripts/check-site.py` 的 `named_by_scripts()` 现在会检查这类图片，少一张就停止构建
- 上线后按复查意见修改：商城首页一直显示右侧购物车；对照表里“底座”紧跟“型号”，一次多显示 200 款并记住位置；空购物车画出三步；手机订单页加“填写邮箱”按钮；设计教程第一屏可以直接写信要接口图纸；底座页更早开始读机械臂数据；发布表单能读懂 12 cm、420 g、2,500 这类写法，读不懂时在输入框下面说明；没有臂展数值、只有说明的 8 台机械臂显示正确；在商城搜索框里输入机械臂型号或 Basalt 会给出正确的去处；筛选行收起时也看得见已选的值；键盘焦点框不再被切掉或挡住；手机上订单底栏和首页机械臂列表重排；打印用白底，商品卡不会被切成两页；同一个动作统一叫“更换机械臂”；手机浏览器的地址栏收起或出现时，机械臂卡片不再重画，列表不会跳到底；从底座页返回时总能回到原来那一款，浏览器重新加载页面时也一样；选了 Basalt 暂不支持的机械臂，第一步直接给出“有底座时通知我”；底座页在 300 到 385 px 的手机上不再超出屏幕，数量框不再盖住价格；型号搜索里输入 KR 10 不再先列 KR 1000；电脑上打开弹窗时右侧不再露出深色条；共享资源版本 `20261229-shop2`
- 最后一轮复查之后的修改：写错的邮箱（末尾多了逗号或句号、连着两个点、带尖括号、用分号写两个）会被拦下来并说明；所选机械臂暂不支持时，购物车里已有工具的商品页只说一种情况，加号变灰；电脑上加入购物车以后，黑色提示不再盖住商品的按钮，右侧购物车直接显示结果；手机商品页不再同时出现两个金色按钮；手机横竖屏切换后，机械臂小图的大小正确；搜索 delta robot、delta机器人 先列并联机器人，再列台达的机械臂；厂商页里已选的机械臂写“已选择”；FR3 Duo 和 Marvin Pro 两款双臂机型补上末端总线的备注，结果为“待确认”；使用手册与 Basalt 页写明每次换工具之前先让工具停下，使用手册与底座页写明两路 24 V 不能同时接；中英文逐页改过一遍措辞（工具统一用“把”，“旧款”改为“旧型号”，“还没有人做”改为“暂无提供方”，首页与公司页的几处句子）；10 份数据手册重新生成；共享资源版本 `20261229-shop3`
- 发布前三位检查员只看这次改动，查到的问题已修复：在手机上打印机械臂库，得到完整的对照表，不再只有 15 款和空白页；粘贴邮箱时带进来的看不见的空格会自动去掉，不再说格式不对；最小值比最大值大时，改对任意一个，提示就消失；旧浏览器不认识 `:focus-visible` 时，购物车照常显示；键盘离开手机底栏后，底栏会收起；滚到商品列表末尾、右侧购物车已经离开窗口时，加入购物车会显示黑色提示；变灰的加号在鼠标下不再变色；规划中的工具统一写“有提供方之后给出”；机械臂暂不支持时统一写“换一款机械臂或等到有底座时再下单”；手机上英文商品卡的编号和提供方排在一行；数据手册里的“重量”改为“质量”。每一条都有自动测试或在 Chrome 里逐条核对过
- 第三次发布以后，四位检查员在 `https://xilume.co` 上验收，查到的问题已修复：不用电的工具，视频生成不了模型时，有 3D 文件的人可以直接发送表单（原来会被拦下），自动回复、已发出页面和规则页写明可以附上自己的 3D 文件；模型生成途中点发送，页面说明“模型还在生成”；投稿页循环播放的短片从头开始时不再闪黑，由 `scripts/scan/loop.cjs` 重新生成；设计教程里启动和堵转两项检查改用机械臂末端给的电流做上限；打印机械臂库时相邻两列不再连在一起（原来 0.02 和 50 mm 会读成 0.0250 mm），打印以后列表和键盘焦点回到原来的位置；手机工具页打开购物车再关上，键盘焦点回到底栏；2020 年的 Safari 13.1 里四步可以走完，版式会差一些（只在 Chrome 里模拟过）；工具页底部一排由“同类工具”改名“其他工具”。发布前两位检查员只看这次改动，查到的 8 处也已修复，例如：回信和使用手册漏写了视频链接或自己的 3D 文件；24 V 从机械臂外面接电缆的工具，三项检查写明用哪个电流；手机上打印厂商页以后，同一张卡片停在原来的高度；`scripts/add-design.py` 催 3D 文件时不再要 `.glb`。共享资源版本 `20261229-shop4`
- 第五次更新（用户 2026-12-29 的两条要求）：机械臂库补上漏收的型号。用户问到的那款机械臂以前因为一条旧规则没有收录，也没有告诉用户，这是错误；规则已更正，公开出售的机械臂都收录。新增 16 家厂商，一共 23 款，每个数字都由第二位核对员对照厂商公开资料重新读过。设计教程写明熙联迈的工程师协助设计、提供技术支持，全部免费：第一屏一栏、侧栏、八步例子和最后一节都有“联系工程师”，通向联系页，主题选好“设计协助”，问题框里有三行待填的内容；发布工具页也写明。共享资源版本 `20261229-shop5`
- 第六次更新（用户 2026-12-29）：公司页（中英文）重写，只讲我们解决的问题和做事的态度。首屏把机械臂库里查得到的全部法兰孔位按同一比例画在一起；接着用同一把电动螺丝刀说明换一款机械臂要重做什么；然后是共用的接口；态度写成七条规则，每条链接到网站上能核对的那一页，其中一条写明工程师协助设计、全部免费；最后是团队和联系方式。市场数字、收入一节、产品状态表已拿掉。数字和孔位墙由程序从机械臂库算出，发布前由四位读者（机器人工程师、英文编辑、事实核对、公司传播）各读一遍，再由三位检查员（设计、第一次来的读者、无障碍与打印和加载）看过，最后由两位新读者核对改过的句子，意见逐条改进。公司页和首页对比图里的小图重新导出，体积减半；全站的复制按钮点过以后不再变窄。机械臂库又补上 34 款、10 家厂商，每款都由第二位核对员对照厂商公开资料读过；丰田 HSR 只租借不出售，没有收录。共享资源版本 `20261229-shop6`
- 第七次更新（用户 2026-12-30）：B601 的两个版本（B601-DM、B601-RS，法兰是 27 mm 圆周上六个 M3）从“暂不支持”改为“先装转接板，再装 Basalt”，可以一路选到下单。转接板写成熙联迈的配件“B601 转接板”，标“即将推出”和“询价”，不写形状、尺寸、质量和价格；每个 Basalt 配一块，购物车、订单和发出的邮件里自动带上，不单独存进订单。机械臂库、底座页、商城、商品页、订单、首页和商城的型号搜索、集成咨询、使用手册、规则、公司页都按这个结果写；机械臂库的“底座”筛选多一项“先装转接板”。只有 `scripts/toolplace/armdata.py` 的 `PLATES` 里点名的机械臂有这个结果，`site.js` 的 `PLATED` 要同时改，测试会核对两处；孔位相同的其他机械臂仍是“暂不支持”，加之前先问用户。B601-RS 的末端供电厂商自己写法不一（常见问题写 24 V，硬件说明写 48 V），页面按 48 V 处理，写明要从机械臂外部接 24 V 电缆。发布前四位检查员和一位复核员只看这次改动，44 条意见里核实 23 条，全部改好，例如：以前选过 B601 的访客，浏览器里存的是“暂不支持”，现在打开网站时自动改正；在商城搜索“转接板”会说明它自动加在订单里；使用手册把装转接板写在第 1 步之前；集成咨询页的示意图画出转接板的位置，窗口窄于 1100 px 时改成文字列表；手机上底座页的英文汇总不再有重叠的字；回信模板补上转接板和 48 V 两种情况。改完后又由同样的人数复查一轮：这 23 条都已解决，另外核实的问题合并后改了 19 处，例如：“供电和总线从哪里接”的说明不再和 48 V 的警告矛盾；使用手册提醒盖好末端空着的接头；集成咨询页只输入型号（例如 UR5e）也能认出机械臂；手机和 1280 px 宽的窗口里写全 B601 的型号；转接板的十几种写法都能在商城搜到说明；转接板的每一行显示都有测试守着。共享资源版本 `20261230-shop7`
- 优傲 UR15、UR18、UR8 Long 标“旧型号”已核对：优傲官网上这三款的地址现在显示 UR17g-1300、UR18g-950、UR10g-1750，负载和臂展分别相同。UR3e、UR7e、UR12e、UR20、UR30 在官网上改用带臂展的名字（例如 UR7e-920），库里用原来的名字，两种写法都能搜到
- 未验证：真实表单提交（订单、底座通知、不用电的工具、设计文件四类新来源页各需要激活一次 FormSubmit，自动回复没有真实收到过）；手机扫描只用渲染出来的视频试过，没有用真实手机拍的视频试过；中国大陆网络；Safari、Firefox、真实手机与读屏软件；机械臂数据没有向厂商确认；规则页没有经过法律审阅
- 留给下一轮：约三分之一的机械臂没有查到法兰数据，不能说库已经齐全；第五轮留下、现在没有页面使用的旧图片（例如 `images/basalt/` 里的转台序列）没有删除；工具满 250 把左右时，商城页内的数据要改成单独的文件；有两把工具标价以后，价格筛选和价格排序会自动出现

## 2026-12-22 第五轮：ToolPlace 与全站重做（正式上线已验证）

- 用户要求：把机器人末端工具市场 ToolPlace 正式做进官网，让大量设计者把开源设计放进来，前期不收佣金，机械臂一方能直接找到并提出想要的工具；同时修掉官网割裂和没做好的地方，让人一眼看懂熙联迈做什么；先做完整计划，再大规模执行，直接发布到官网。长期决定见 `docs/WEBSITE_CONTEXT.md` 的“2026-12-22 第五轮”一节。基线 main `4d12ea2`，分支 `feat/toolplace`
- 已修改：
  - 新增 `/toolplace/`（中英文）：工具墙与搜索、五把工具各一页（3D、机器人读到的内容、尺寸图与限值、负载、文件下载）、六个公开征集、机械臂核对（17 家厂商的 39 台机械臂，只抄公开资料并附来源）、使用手册、发布设计（在浏览器里读 STL / OBJ / 3MF，文件不上传）、提交需求、规则（含“你的数据”），以及两个 `noindex` 的“已发出”页面
  - 重做首页、公司、联系、Basalt、ToolIF、集成方案、404；新增 `/contact/sent/`。调试工具各页统一版式、第二行导航与手机折叠，和旧版逐页比对，价格、参数、下载包与联系方式没有变化
  - 共用部分：主导航新增 ToolPlace，页脚按 ToolPlace / 平台 / 调试工具 / 公司四列；语言链接写进页头，不再依赖脚本；悬停预加载；页面切换过渡；所有表单增加“复制填好的内容改用邮件发送”
  - 数据修正：电动刀两片刀的面朝向原来写反（`stage/geo.mjs`），改正后重新取点，`toolif/shapes.js` 的电动刀为 3390 个点；电动刀的全部图片按改正后的模型重画
  - 工程：`scripts/build-toolplace.py` 与 `scripts/toolplace/`（页面生成器与数据）、`scripts/add-design.py` 与 `docs/TOOLPLACE_LISTING.md`（收到设计后上架，上架后自动出现在工具墙、需求表单、目录与 sitemap）、`scripts/build-sitemap.py`、`scripts/render/`（图片重画）、`toolplace/mesh.mjs` 与 `toolplace/mesh-worker.mjs`（读模型文件）、测试 `scripts/test-pages.py`、`scripts/test-toolplace.py`、`scripts/test-designs.py`、`scripts/test-mesh.mjs`；CI 增加对应步骤；共享资源版本升为 `20261222-toolplace`
  - 读模型引擎修复（同日第二次发布）：OBJ 里凹形的多边形面、用逗号写小数的文件、带 BOM 的文件、宽板与长工具的安装面、坐标无效的文件；`toolplace/drop.mjs` 为坐标无效的文件增加提示；首页看图窗口的关闭按钮补上 `type`
- 本地测试：维护工具 11 项、页面规则 8 项、ToolPlace 31 项、设计上架 26 项、语言导航 12 断言、联系 28 场景、Shop 26 检查、模型读取 51 项（首次发布时为 27 项）与 Stripe 离线测试全部通过；构建 587 文件 / 111 HTML / 87 可索引页 / 8901 引用；产物脚本语法检查通过。提交内容按 LF 换行单独导出后重跑一遍，结果相同
- 实际本地浏览器（无界面 Chrome，桌面 1440 与手机 390）：两条路径走通（找工具 → 工具页 → 核对机械臂 → 提交需求；拖入 STL → 量尺寸 → 填入表单），没有发送任何表单；107 个页面打开时不向其他主机请求，也不在浏览器里留数据；调试工具 159 个页面视图无脚本错误、缺文件或横向滚动；首页首屏在 1280×600 到 1920×960 与 820、390 宽共八种窗口、中英文均无重叠；发送按钮下方的链接在 360 至 430 宽都能点到。手机慢速 4G 模拟：首页、ToolPlace、电动螺丝刀页、ToolIF 的最大内容绘制为 1.6 至 1.75 秒，布局偏移不超过 0.001
- 已合并：本机没有登录 GitHub，没有建 PR。先把分支快进推送到预览分支 `codex/cloudflare-20261011`，在预览站核对（586 个文件逐一一致、两条路径走通、响应带 `X-Robots-Tag: noindex`），再把 `feat/toolplace`（head `77a32b66effb936eb8bffffb809a027fb5610d21`）以合并提交 `d0d82bd5d91d9ecc025dde753f3d0047fcfac754` 推送到 `main`，没有强推；[main CI](https://github.com/xilume/xilume.github.io/actions/runs/51161132175) 通过。第二次发布：head `f2301f2`，合并提交 `b4ac25548121a5f5b4b421ff8fe0a595873d698d`，[main CI](https://github.com/xilume/xilume.github.io/actions/runs/51164732633) 通过
- 已部署：Cloudflare Pages 部署 `d9e61f15-e547-4c02-92de-ab59ba475dee` 于 `2026-12-22T20:26:26Z`（北京时间 12 月 23 日 04:26）成功；第二次部署 `dab9c3fd-5c5d-45ff-9c2f-592a2535d450` 于 `2026-12-22T20:43:25Z`（北京时间 04:43）成功
- 已线上验证：`xilume.co` 上 586 个发布文件与通过测试的构建逐一比对，内容一致，MIME 正确；`/README.md`、`/AGENTS.md`、`/docs/WEBSITE_CONTEXT.md`、`/scripts/sync-site-chrome.py` 等 12 个维护地址均为 404；无界面 Chrome 在正式站走通两条路径（英文桌面：首页 → 搜索 → 电动螺丝刀 → 提交需求，表单发往 `contact@xilume.co`；中文手机：首页 → 发布设计 → 选择 STL → 尺寸进入表单），没有发送表单；46 个页面无脚本错误、失败请求或横向滚动；正式站另有 Cloudflare 自己的页面浏览统计脚本。第二次发布后把文件比对、两条路径与 46 个页面重做一遍，结果相同；旧站的 314 个文件地址全部仍在
- 未验证：真实表单提交（发布设计、提交需求、集成方案、联系四类表单的新来源页各需要激活一次 FormSubmit，`_next` 返回页与自动回复没有真实收到过）；中国大陆网络下验证码能否打开；Safari、Firefox、真实手机与读屏软件；机械臂数据由公开资料抄录，没有向厂商确认；规则页与“你的数据”没有经过法律审阅；底座旋转方向以渲染图为准，未与实物核对

## 2026-12-21 第四轮：保留底座换上工具的过程、工具侧接口细节（正式上线已验证）

- 用户看过第三轮上线版本后提出两条要求：换工具的动画要保留底座换上去的部分（重点是底座的快换，不是工具）；工具上的接口面目前是平的，要加上对应的接口细节。长期决定见 `docs/WEBSITE_CONTEXT.md` 的“2026-12-21 第四轮”一节。基线 main `17b93c9`，分支 `stage/quick-change`
- 已修改：`stage/stage.mjs`（第一把工具与工具互换共用一段换装过程：悬停、按下、旋转 40°、锁定、读取、提起；白闪只省掉走回转盘；换装先俯视两个接口面再转到侧面；提起后镜头跟着工具到工作台；标注改为手腕一侧的一列，空间不够时只显示步骤名称并保持在画面内）；`stage/geo.mjs`（工具侧接口面：带三个凸耳的环与环内十个焊盘；底座与工具侧面的对位标记；去掉模块里一圈已经看不见的环）；`stage/rig.mjs`（标记的材质）；`scripts/sample-shapes.mjs` 与 `toolif/shapes.js`（接口面和标记不计入点云，重新采样）；`xl-pages.css`（首屏文字决定舞台最小高度，矮窗口标题随高度缩小，说明段落行宽 27em）；三张舞台静态图重新截取；`scripts/sync-site-chrome.py` 版本升为 `20261221-stage3` 并同步 66 个页面（只改了版本号）；`AGENTS.md`、`docs/WEBSITE_CONTEXT.md`
- 修改前发现的线上问题：12-19 文案改长后，首屏在常见笔记本窗口下文字与工具按钮重叠（本地量得 1366×657 重叠 16 px、1536×730 重叠 27 px、1280×600 重叠 7 px，标题顶到导航下沿）。本轮已修正，同样尺寸下间距为 18 / 18 / 24 px，1100×760、1440×900、1920×960 为 22 / 59 / 86 px；中文首页与 390×844、820×1100 无重叠
- 本地测试：维护工具 10 项、语言导航 12 断言、联系 28 场景、Shop 26 检查、Stripe 离线 41 项通过；构建 314 文件 / 80 HTML / 63 可索引页 / 4677 引用；24 个产物脚本语法检查通过
- 实际本地浏览器：78 个页面 × 1440×900 / 390×844 共 156 项，无脚本错误、失败请求或横向溢出（在最终构建上重跑）。换装过程逐步截图：1440×900、1366×768、1100×760、390×844，覆盖从只有底座装第一把（熨斗、电动刀）与工具互换（电动刀、电动螺丝刀、工作灯、热熔胶枪），以及提起后镜头跟到工作台。舞台按实时方式运行两次（各约 190 秒舞台时间）：自动演示一轮，再在换装途中点别的工具、点 Basalt、连点三把工具、点画面里的底座并拖动，事件顺序正确，无脚本错误。无 WebGL、减少动态效果、中文首页、ToolIF 页点云查看器（新采样的外形）、真实指针的悬停 / 点击 / 拖动 / 图片对话框均通过
- 已合并：[PR #40](https://github.com/xilume/xilume.github.io/pull/40)，head `5a04da9632b048ad97738375a712c9d72d544404`，合并提交 `aa200d5a0a0253747e2c95fb46c1b1a43e0953bf`；[PR CI](https://github.com/xilume/xilume.github.io/actions/runs/50738202771) 与 [main CI](https://github.com/xilume/xilume.github.io/actions/runs/50738884374) 通过
- 已部署：Cloudflare Pages 部署 `c557a3a3-ce6f-487d-b4a5-f025234a20ef` 于 `2026-12-21T05:57:22Z`（北京时间 13:57）成功
- 已线上验证（`xilume.co`，用户电脑上的内置浏览器）：13 个页面与 18 个脚本、样式、图片、sitemap 资源共 31 项 HTTP 200 且 MIME 正确；`stage.mjs`、`geo.mjs`、`shapes.js`、`xl-pages.css` 与三张舞台静态图的字节数和本次提交一致；页面引用的版本为 `20261221-stage3`；`/README.md`、`/AGENTS.md`、`/docs/WEBSITE_CONTEXT.md`、`/docs/WEBSITE_STATUS.md`、`/scripts/sync-site-chrome.py`、`/scripts/sample-shapes.mjs`、`/scripts/build-site.py`、`/.github/workflows/pages.yml` 均为 404。线上舞台在 WebGL 2 下逐步推进：装熨斗、换电动刀、换电动螺丝刀、回到底座，中文首页装工作灯、换热熔胶枪，事件顺序正确、无脚本错误，中文首页读到的步骤名称为“按下、旋转 40°、识别工具、抬起”；同步推进时每帧约 4.9 ms（画布 1009×468）。把窗口模拟成 1366×657 后首屏文字与工具按钮间距 18 px，截图目视正常
- 未验证：真实表单提交；Safari、Firefox 与真实手机；内置浏览器面板处于隐藏状态时刷新受限，没有取得真实的连续帧率，新的换装过程没有在线上用肉眼连续观看

## 2026-12-19 文案去 AI 味（已合并并部署）

- 范围：首页、Basalt、ToolIF、接入工具、集成、公司、产品总览、联系（中英）全面改写；调试工具线（Octant、XE826、DualCANFD、Mini PCIe CAN FD + RS-485、接口芯片、USB SMBus、方案、应用、下载、TraceBox）改写口号式标题与套话；页脚与调试工具横幅（`scripts/sync-site-chrome.py`）同步
- 用户预览后追加：ToolIF 描述服务写作“（初次免费）/ (first one free)”；全站“咨询集成 / 联系集成 / Contact for integration”按钮改为“咨询方案 / Discuss a solution”；顶部导航“集成 / Integration”改为“集成方案 / Integration solutions”
- 中文首页标题加 `word-break:keep-all`，避免手机端单字换行
- 已运行：sync-site-chrome、test-site-tools、语言导航、联系表单、Shop、build-site、check-site、`node --check site.js`；Chromium 1440px 与 390px 抽查首页中英、公司、Basalt 中文、Octant、Mini PCIe CAN FD + RS-485 中文，无 JS 报错
- 未完成：推送、合并、发布到 xilume.co 与线上验证；本会话没有仓库写权限
- 2026-12-21 核对补记：上面一行是该会话结束时的状态。此后已由 [PR #39](https://github.com/xilume/xilume.github.io/pull/39)（`2026-12-20T03:32:31Z` 合并，合并提交 `889beb8`）及其后的 `367fd5a`、`17b93c9` 进入 main；[main CI](https://github.com/xilume/xilume.github.io/actions/runs/50583436940) 通过，Cloudflare Pages 部署 `b6bd687e-fdce-4c90-a962-2c656c739a2c` 于 `2026-12-20T05:00:23Z` 成功。2026-12-21 在 `xilume.co` 上看到改写后的首页标题、导航“Integration solutions”与按钮“Discuss a solution”；其余页面的线上文案没有逐页核对


## 2026-12-19 第三轮：换工具更快、五把示例工具、点进底座看（正式上线已验证）

- 用户看过第二轮上线版本后提出第三轮要求（换工具太慢，要一次白闪直接到下一把；多做几把工具；电动刀穿模；动作整体加快；没有工具时能点进底座看详情、照片、接口）。长期决定见 `docs/WEBSITE_CONTEXT.md` 的“2026-12-19 第三轮”一节。基线 main `0868778`，分支 `redesign/stage-2`
- 已修改：`stage/stage.mjs`（白闪切换、整体提速、只有底座时的展示姿态与近看、拖动环绕、每把工具各自的工作镜头与起始姿态、按标题右边界取景、两套标注布局）；`stage/rig.mjs`（六位转盘、三把新工具、每把工具的工件、案板与西瓜片落位、底座可点）；`stage/geo.mjs`（电动螺丝刀、工作灯、热熔胶枪外形；底座按公开外观图重画）；`toolif/tools.js`、`toolif/shapes.js`、`scripts/sample-shapes.mjs`（三把新工具的描述与点云）；`toolif/viewer.js`（细长工具留出标注位置）；`home.js`（Basalt 按钮、底座信息区、外观图放大、窄屏按钮行跟随）；`xl-pages.css`、`xl.css`（白闪、底座信息区、放大图、按钮行与标签行可横向滚动、暗角随标题右边界）；首页与 ToolIF 页中英文（按钮与标签为五把工具，舞台下方新增底座信息区）；静态图 `images/stage/poster-1600.webp`、`poster-900.webp`、`wrist-1700.webp` 重新截取；共享资源版本升为 `20261219-stage2` 并同步全部普通页面。型号参数、价格、Logo、表单未动
- 本地测试：维护工具 10 项、语言导航 12 断言、联系 28 场景、Shop 26 检查、Stripe 离线 41 项通过；构建 314 文件 / 80 HTML / 63 可索引页 / 4677 引用；24 个产物脚本语法检查通过
- 实际本地浏览器：78 个页面 × 1440×900 / 390×844 共 156 项，无脚本错误、失败请求或横向溢出（首轮发现 ToolIF 页手机宽度下五个标签撑出横向滚动，已改为标签行自身横向滚动后复查通过）。舞台按实时方式连续运行约 230 秒舞台时间：无人操作时按“底座、熨斗、电动刀、电动螺丝刀、工作灯、热熔胶枪、底座”轮流两遍；随后点电动螺丝刀、点 Basalt（近看）、再点（退回）、再点（近看）、点热熔胶枪、同一把再点一次、连点三把不同工具、在画布上点底座与拖动环绕，事件顺序与舞台下方信息区一致，无脚本错误。逐帧截图核对：从底座装第一把工具的按下、旋转、读到工具、抬起；五把工具各自的白闪切换与干活过程；电动刀从侧面与低角度看刀身、案板、西瓜片互不穿过；底座远看与近看、拖到侧面看接口；1024、1280、1366、1440、1920 桌面与 390 手机；没有 WebGL、减少动态效果、中文首页；ToolIF 页三把新工具的点云与工具卡
- 已合并：[PR #37](https://github.com/xilume/xilume.github.io/pull/37)，head `ec249a7463f8ca4094ce466d0a46637307998bca`，合并提交 `3cd517fcd6f34a000acf15ff7f44c4696f09ccb9`；[PR CI](https://github.com/xilume/xilume.github.io/actions/runs/50361768455) 与 [main CI](https://github.com/xilume/xilume.github.io/actions/runs/50361876186) 通过
- 已部署：Cloudflare Pages 部署 `472148a8-dfe8-4d2d-9700-0dbbaa635398` 于 `2026-12-18T18:36:20Z`（北京时间 12-19 02:36）成功
- 已线上验证（`xilume.co`，用户电脑上的内置浏览器）：13 个页面与 18 个脚本、样式、图片、sitemap 资源共 31 项 HTTP 200 且 MIME 正确，三张舞台静态图的字节数与本次提交一致；`/README.md`、`/AGENTS.md`、`/docs/WEBSITE_CONTEXT.md`、`/docs/WEBSITE_STATUS.md`、`/scripts/sync-site-chrome.py`、`/scripts/sample-shapes.mjs`、`/redesign/` 及一个不存在的路径共 8 项 404。首页引用 `20261219-stage2`，按钮依次为 Basalt 与五把工具，舞台下方默认是底座信息区，三张外观图已加载；中文首页、ToolIF 中英文页的五个标签、Basalt 页与 Octant 页（US$199 未变）内容核对通过；首页与中文首页的 robots 仍为 `index, follow, max-image-preview:none`。舞台在该电脑的核显（WebGL2）上启动；用舞台自带的时钟推进：从底座装上熨斗并熨完，依次白闪换到电动刀、电动螺丝刀、工作灯、热熔胶枪，各自完成，再回到底座近看，事件顺序正确，舞台下方的信息区同步，无脚本错误。同步渲染测得每帧约 7.7 到 10.2 毫秒（只有底座 9.2、近看 9.0、熨斗 10.2、其余四把 7.7 到 8.1），未触发降画质
- 未验证：真实表单提交；Safari、Firefox 与真实手机；内置浏览器面板处于隐藏状态，浏览器限制了它的刷新频率，没有取得真实的连续帧率，白闪与提速后的观感未在线上用肉眼连续观看；线上逐页目视

## 2026-12-18 第二轮：首页舞台、点云外形、调试工具定位（正式上线已验证）

- 用户看过当天上线的版本后提出第二轮要求，长期决定见 `docs/WEBSITE_CONTEXT.md` 的“2026-12-18 第二轮”一节
- 已修改：首页首屏改为可交互 3D 舞台（`stage/`、`vendor/three/`、`home.js`、`xl-pages.css`）；工具外形改用点云（`toolif/shapes.js`、`toolif/viewer.js`、`toolif/tools.js`、`scripts/sample-shapes.mjs`）；首页、Basalt、ToolIF、工具表格、集成、产品总览、公司页的中英文文案与版式（“哪边接什么”、Basalt 装在手腕上的图、ToolIF 1.0、工具表格新增选填的 3D 模型链接）；共享页头页脚（导航与页脚的“调试工具”，旧产品页页头下的一行说明，结算页除外）；Octant 与 Shop 中英文各一句引导语。型号参数、价格、Logo、Contact 表单未动
- 工程：发布白名单加入 `stage`、`vendor`；CI 对 `_site` 中的 `.js` 与 `.mjs` 都做语法检查；共享资源版本升为 `20261218-stage1`
- 本地测试：维护工具 10 项、语言导航 12 断言、联系 28 场景、Shop 26 检查、Stripe 离线 41 项通过；构建 314 文件 / 80 HTML / 63 可索引页 / 4669 引用；24 个产物脚本语法检查通过
- 实际本地浏览器：78 个页面 × 1440×900 / 390×844 共 156 项，无脚本错误、失败请求或横向溢出。舞台按实时方式连续运行约 150 秒舞台时间：无人操作时自动轮流（熨斗、电动刀、再熨斗），工作途中点另一把工具、换工具途中点卸下、再点熨斗，均无脚本错误，舞台下方的工具卡步骤、控制量与读数和舞台一致。另查：没有 WebGL 时保留静态图且按钮仍显示工具卡与点云；系统“减少动态效果”时不自动演示、点按钮直接到位；中文首页；1024、1440、1920 桌面与 390 手机截图
- 已合并：[PR #34](https://github.com/xilume/xilume.github.io/pull/34)，head `cc55576fe0f4be12a87fd25d10fe7d8e8026a983`，合并提交 `880aac4d2f9361260626772922425fdb690c8312`；[PR CI](https://github.com/xilume/xilume.github.io/actions/runs/50261904579) 与 [main CI](https://github.com/xilume/xilume.github.io/actions/runs/50262108392) 通过
- 已部署：Cloudflare Pages 部署 `c0963611-6615-4cdf-ab6e-767c50d8ad6d` 于 `2026-12-18T09:03:13Z` 成功
- 已线上验证（`xilume.co`，用户电脑上的内置浏览器）：20 个页面与 18 个脚本、样式、图片、sitemap 等资源共 38 项 HTTP 200 且 MIME 正确，`.mjs` 为 `application/javascript`；`/README.md`、`/AGENTS.md`、`/docs/WEBSITE_CONTEXT.md`、`/scripts/sync-site-chrome.py`、`/scripts/sample-shapes.mjs`、`/redesign/`、`/hero.js` 及一个不存在的路径共 8 项 404。首页舞台在该电脑的核显（WebGL2）上启动，自动演示装上熨斗后，下方显示工具卡、点云和读数；连续同步渲染 20 帧平均约 8.4 毫秒一帧。逐页核对：首页、Basalt、集成页不再出现“Rev A / May change”，Basalt 页有手腕图与“哪边接什么”，ToolIF 页有“Version 1.0”且无功能安全一行，工具表格含 3D 模型链接字段且仍发往 `https://formsubmit.co/contact@xilume.co`、验证码与自动回复开启，产品总览为“Debug tools”，Octant 页有说明行、价格仍为 US$199，首页与公司页四页的 robots 标记不变，公司页保留与加州大学无隶属关系的小字
- 未验证：真实表单提交及 FormSubmit 对新字段的接收；Safari、Firefox 与真实手机；内置浏览器面板处于隐藏状态，浏览器限制了它的刷新频率，没有取得真实的连续帧率；线上逐页目视
- 上线后的小修（随本记录一并提交）：页面被浏览器降频时，舞台不再把间隔很长的帧当成设备慢而降低画质
- 小修与本记录已合并：[PR #35](https://github.com/xilume/xilume.github.io/pull/35)，head `425bd074af2133d9fa2e73c96b054002d842ac51`，合并提交 `8d0d19a369a25cf88327e34e640b558a244fa4ad`；[PR CI](https://github.com/xilume/xilume.github.io/actions/runs/50262795086) 与 [main CI](https://github.com/xilume/xilume.github.io/actions/runs/50262969999) 通过；Cloudflare Pages 部署 `cbe17c22-553c-407d-b25b-3ff0804c529d` 于 `2026-12-18T09:08:20Z` 成功。线上确认 `/stage/stage.mjs` 已是新版本；在线上首页用舞台自带的时钟推进，电动刀从装上、切三刀到完成、再卸下回到空闲，事件顺序正确，无脚本错误

## 2026-12-18 官网改版：机器人通用工具底座为主（正式上线已验证）

- 用户要求把官网主角改为机器人通用工具底座，旧的 CAN FD / 串口产品保留为第二条产品线，并于 2026-12-18 确认直接上线。长期决定见 `docs/WEBSITE_CONTEXT.md` 的“2026-12-18 官网改版决定”。基线 main `01ec2ef`，分支 `redesign/readout` 与 `redesign/readout-followup`
- 重建的中英文页面：首页、`/products/basalt/`、`/toolif/`、`/toolif/describe/`、`/integration/`、`/products/`、`/about/`、`/contact/`，以及 `404.html`。新增 8 个可索引 URL 并写入 sitemap；原有 URL 全部保留。首页与 About 四页保留 `index, follow, max-image-preview:none`
- 新设计系统：`xl.css`（页头页脚与组件）、`xl-pages.css`（新页面版式）、自托管字体 `fonts/`；新页面带 `<body class="xl">`。其余 57 个旧页面内容不变，只换页头页脚并追加 `xl.css`、`xl-legacy.css`（夜色背景、统一字体、药丸形墨色按钮）。旧样式表中的旧页头页脚规则已删除，`hero.js` 已移除（只有旧首页使用）
- 页头导航改为 Basalt / ToolIF / 接入工具 / 集成 / CAN 与串口 / 公司，1040px 以下折叠为全屏菜单；语言切换沿用原逻辑（保留查询与锚点、无中文对应页时回退）
- 互动：首页工具卡标签；“机器人读到什么”画布（外形范围、质心、工作部位、压力方向）与由描述生成的控制/读数面板；工具表格的实时预览、512 字节计数、示例填充、保存副本与空白 PDF；Basalt 29 帧拖动转盘
- 新增两个表单（工具表格、集成咨询）沿用 Contact 规则：发往 `contact@xilume.co`，FormSubmit 原生 POST，`_captcha=true` 与 `_autoresponse`，不用 AJAX。Contact 页面的表单标记与 `contact/contact.js` 未改，`contact/contact.css` 按新外观重写
- 本地测试：维护工具 10 项、语言导航 12 断言、联系 28 场景、Shop 26 检查、Stripe 离线 41 项与全部产物 JS 语法检查通过；构建 304 文件 / 80 HTML / 63 可索引页 / 4614 引用通过
- 实际本地浏览器：全部 78 个页面（重定向页除外）× 1440×900 / 390×844 共 156 项，无脚本错误、失败请求或横向溢出，页头页脚均在。逐项操作过：首页三个工具卡标签；画布在熨斗加热、电动刀调速时的读数变化；工具表格填写、等级切换、增加控制项、汇总文本；转盘滑块与拖动；ToolIF 六项工具卡切换；三种页面的手机菜单开合与 Escape；语言切换对查询参数和锚点的保留
- 已合并：[PR #31](https://github.com/xilume/xilume.github.io/pull/31)，代码 head `a8249841fae6e4d8e855e37cd8bbb269d9cb9615`，合并提交 `c5baa4c9055d02ecd6949137cd3fad4740798678`；[PR CI](https://github.com/xilume/xilume.github.io/actions/runs/50236726314) 与 [main CI](https://github.com/xilume/xilume.github.io/actions/runs/50236864498) 通过。同日补充 [PR #32](https://github.com/xilume/xilume.github.io/pull/32)（旧产品页统一字体、页脚两行之间补空格、共享资源版本升为 `20261218-readout2`），head `fa1653ab9e1fe1497e0e41a7f860b649a7265310`，合并提交 `37c4d2addc704a022dba2206ac56a6f2bf08eed0`；[PR CI](https://github.com/xilume/xilume.github.io/actions/runs/50239684729) 与 [main CI](https://github.com/xilume/xilume.github.io/actions/runs/50239840714) 通过
- 已正式部署：Cloudflare Pages `27536ed1-5add-4c9d-bc0d-a8bd6d01454b` 对 `c5baa4c` 于 2026-12-18 06:04:35 UTC 报告 Deploy successful，[固定部署](https://27536ed1.xilume.pages.dev/)；`53a36b50-d3d8-4065-893a-17a72893cd7c` 对 `37c4d2a` 于 2026-12-18 06:26:58 UTC 报告 Deploy successful，[固定部署](https://53a36b50.xilume.pages.dev/)
- 已线上资源核验（`xilume.co`，首次部署后）：24 个页面、26 个样式/脚本/字体/图片/PDF/sitemap 资源共 50 项均 HTTP 200 且 MIME 正确；`/README.md`、`/AGENTS.md`、`/docs/WEBSITE_CONTEXT.md`、`/scripts/sync-site-chrome.py`、`/hero.js`、`/redesign/` 及一个不存在的路径共 7 项均 404。第二次部署后确认首页、Octant 中英文页引用 `20261218-readout2`，`xl-legacy.css` 含字体规则，Octant 页标题与正文计算字体为 Hubot Sans，价格仍为 US$199
- 已实际线上浏览器抽查：英文首页 1440×900 首屏与画布（熨斗加热后读数变化）；工具表格示例填充后计数 342 / 512、面板生成、表单目标与验证码字段；Basalt 转盘 29 帧加载并可转动；375 宽中文首页菜单；Octant 桌面与手机宽度。上述抽查无横向溢出。旧版固定部署在同一宽度下的对照表明，Octant 首屏文字压到产品图左缘属于旧版式本身，非本轮引入
- 未验证：三个表单的真实提交（会发信并需要验证码）；FormSubmit 对两个新表单页是否要求再次激活；线上只抽查了上列页面，其余页面依据本地全量浏览器检查与线上资源核验，没有逐页线上目视；未在 Safari、Firefox 或真机上检查
- 本轮未改：字标与图标、旧产品的型号参数与价格、Shop 与 Stripe 配置、下载包、域名与邮箱电话

## 2026-10-29 芯片首屏与新卡 XL1326 小丝印（正式上线已验证）

- 用户明确要求恢复芯片总览为首页默认第一屏，新品排在第 2–5 项；确认新卡使用 XL1326（无 A 后缀），并要求两张主图加入小号芯片丝印。基线 main `4b241d5`，分支 `codex/chip-first-xl1326-marking-20261029`
- 双语首页顺序统一为芯片总览 → Mini PCIe CAN FD + RS-485 → Octant → XE826 → Dual Mini PCIe CAN FD；同步 H1/H2、默认 active/inert、五个标签、首图预加载与分享图。中文首屏副标题精简为“模块与接口芯片”，避免末字单独折行；新品 H2 保持原宣传样式
- 新增两张带小号 Xilume / XL1326 的主图，标记位于右下方四边细引脚的方形主芯片，低对比灰色、无 A 后缀、无日期或批号；保留 v1 原图。浅灰图实际 1584×993，深色图 1586×992，HTML/分享尺寸已按实际设置；不声称字体比例精确对应实物制程
- 新图同步至双语首页、嵌入式列表、接口选型、Solutions、Shop、新卡详情、分享/结构化数据与购买预览 catalog。catalog 脚本六处引用和共享资源均更新缓存版本；旧 DualCANFD 的 XL1326-A 素材、产品价格、家族结构和付款配置保持原状态
- 本地测试：维护工具 10 项、语言导航 12 断言、联系 28 场景、Shop 26 检查、Stripe 离线 41 项与 JS 语法均通过；构建 233 文件 / 72 HTML / 55 可索引页 / 3201 引用通过
- 实际本地浏览器：双语首页、Products、详情、嵌入式列表、接口选型、Shop、购买预览、Solutions 共 16 路由 × 1440×1000 / 390×844，共 32 项无横向溢出、可见坏图或误启付款。购买预览均 US$99.00 且加载新的浅灰 v2 图；错误/警告日志为空
- 双语五项轮播在桌面/手机逐项切换与末项回到首项均通过，共 20 个逐项检查，始终一个 active/selected、图片正常；默认首页均为芯片。图片文字及主要结构已目视检查，独立静态检查未发现首屏状态、缓存或素材引用遗漏
- 已合并：[PR #29](https://github.com/xilume/xilume.github.io/pull/29)，代码 head `826a9c0327e59146943e352b647c9cb23c59e36f`；[PR CI](https://github.com/xilume/xilume.github.io/actions/runs/40963134700) 与 [main CI](https://github.com/xilume/xilume.github.io/actions/runs/40963217146) 均成功，合并 SHA `eadc1fdb55f7858051f5618d8c506f4af6f17d69`
- 已正式部署：Cloudflare Pages `00a6abeb-4f2a-4528-bd52-82ef754dca43` 对该合并 SHA 于 2026-10-29 15:07:50 PDT（22:07:50 UTC）报告 Deploy successful，[固定部署](https://00a6abeb.xilume.pages.dev/)
- 已线上资源核验：61 个变更发布资源及额外导航/付款配置共 63 个资源均 HTTP 200、MIME 正确并匹配构建，仅允许既有 Cloudflare beacon/已知换行差异；4 类维护路径均 404。双语五项顺序、芯片首屏 H1/预加载/分享图、新卡第二项的延后加载图及新浅灰 catalog/详情/分享图均通过；价格仍 US$99 含两条 DB9 线，付款配置 false / 三链接 null
- 已实际线上浏览器验收：同样 16 路由 × 桌面/手机共 32 项通过，无横向溢出、可见坏图或误启付款，错误/警告日志为空。四种双语/屏宽组合的首页默认均为芯片；另实际选择第二项新品，均正确载入深色 XL1326 v2 图片与原新品 H2 样式，购买预览均 US$99.00 与新浅灰 v2 图
- 正式芯片首屏、带丝印详情截图及两张完整新版主图/提示词已保存于本任务交付目录。生成主图不是引脚、元件或制造批次证明；本轮不新增硬件能力或驱动支持承诺

## 2026-10-29 产品家族层级、首页宣传与紧凑 Solutions（正式上线已验证）

- 用户指出单品不应与家族并列，并要求首页新卡宣传与更紧凑、可继续扩展的 Solutions。基线 main `460f280`，独立分支 `codex/product-family-home-solutions-20261029`
- 双语 Products 总览改为三个真实家族：嵌入式通信、USB 工业通信、接口芯片；新卡与 DualCANFD、XE826 保留在嵌入式通信列表。首页产品类别入口也统一至三个家族，单品详情与采购入口保留
- 双语首页新增新卡深色宣传主图，首屏直接显示 Mini PCIe、2 CAN FD + 6 RS-485、US$99 含两条 DB9 转接线；USB 仅作 11px/10px 辅助说明。原四张轮播保留，合计五张，首页方案预览也加入新卡
- 双语 Solutions 去除大幅重复介绍，改为五项可重复添加的紧凑双列卡片，原四个锚点保留，新方案 `#mini-pcie-multibus-expansion`；详细集成限制、资料与芯片比较按需展开。顶部五项方案菜单桌面三列、小桌面两列，不再铺满视口
- 本地测试通过：维护工具 10 项、语言导航 12 断言、联系 28 场景、Shop 26 检查、Stripe 离线 41 项与全部源 JS 语法；构建 231 文件 / 72 HTML / 55 可索引页 / 3201 引用通过
- 实际浏览器：双语首页、Products、Solutions 在 1440×1000、900×1000、800×1000、390×844 共 24 项，无横向溢出、可见坏图或 H1 数量异常；总览均三家族、方案均五项，首页新卡默认可见。首页方案卡已重置旧平板横向布局，避免窄卡文字挤压
- 双语五张首页轮播逐项切换及末项回到首项全部通过，始终一个 active/selected 且图片正常；手机方案详情/芯片比较展开无整页横向溢出。桌面方案菜单五项完整可见，高度约 396px；独立静态审查发现的分类链接与平板样式问题已修正
- 本地另外检查双语嵌入式列表、新卡详情及 Shop 在桌面/手机下共 12 项，均无横向溢出或可见坏图；较窄桌面 1000×844 的五项方案菜单为两列，高约 562px，可在视口内阅读
- 已合并：[PR #27](https://github.com/xilume/xilume.github.io/pull/27)，代码 head `def9b0596db47d0cae0ca4233aec691a4a088919`；[PR CI](https://github.com/xilume/xilume.github.io/actions/runs/40961161264) 与 [main CI](https://github.com/xilume/xilume.github.io/actions/runs/40961208171) 均成功，合并 SHA `d6257520388858a6c7f7e26800f279f725573003`
- 已正式部署：Cloudflare Pages `6f2454ea-9664-4b29-84a3-a57722c43c3f` 对该合并 SHA 于 2026-10-29 14:53:06 PDT（21:53:06 UTC）报告 Deploy successful，[固定部署](https://6f2454ea.xilume.pages.dev/)
- 已线上文件核验：64 个变更发布资源与额外付款配置共 65 个资源均 HTTP 200、MIME 正确并匹配构建，仅允许既有 Cloudflare beacon 注入与已知换行差异；4 类维护路径均 404。双语首页五张轮播/单一 H1/新卡首屏、Products 三个正确家族、Solutions 五项原有/新增锚点均通过；付款仍 false / 三链接 null
- 已实际线上浏览器验收：同样 6 路由 × 四种屏幕宽度共 24 项通过，无横向溢出、可见坏图、H1 数量异常或错误/警告日志；总览始终三家族、方案始终五项，首页新卡默认可见。双语实际点击 Products → 嵌入式通信 → 新卡详情，列表均包含新卡、DualCANFD、XE826，单品价格仍 US$99 含两条 DB9 转接线
- 正式首页、产品家族总览及紧凑方案页面截图保存于本任务交付目录。新宣传图按已提供实物生成，细微丝印不作为元件或引脚识别证据；本轮无产品规格、价格或收款配置变更

## 2026-10-29 Mini PCIe CAN FD + RS-485 新产品（正式上线已验证）

- 用户明确要求新产品完整融入官网并发布；已确认 Mini PCIe、2 CAN FD、6 RS-485、USB 通信，单张 US$99 含两条 DB9 转接线。未继承其他型号的隔离、速率、系统或驱动参数
- 基线 main `daf7cfd`，独立分支 `codex/mini-pcie-canfd-rs485-20261029`；新增中英文 `/products/mini-pcie-canfd-rs485/` 详情、统一摄影主图与配件实物图，接入双语 Products、嵌入式通信、接口比较、全站产品菜单、选型器、Shop、购买预览及联系预填，补齐 sitemap、canonical、hreflang 与 Product/Offer
- 2026-10-29 连接账户重新读取仅返回 Stripe sandbox、livemode=false。付款开关保持 false，三款链接均 null；本轮可以联系采购，不构成正式刷卡收款上线，未创建或更改 Stripe 对象
- 本地维护工具 10 项、语言导航 12 断言、联系 28 场景、Shop 26 检查、Stripe 离线回归 41 项和全部源 JavaScript 语法检查通过；230 文件 / 72 HTML / 55 可索引页 / 3175 引用构建与检查通过
- 实际本地浏览器：双语详情、产品总览、嵌入式列表、接口比较、Shop、新卡购买预览与采购联系，共 14 路由 × 1440×1000 / 390×844。28 项均无横向溢出或可见坏图，购买预览均 US$99.00、无付款按钮，联系表单正确预填新商品与单价；错误/警告日志为空。桌面详情与 Products、中文手机首屏已目视检查
- 独立静态审查未发现阻碍发布的问题；类别架构文案已改为核对系统适配，避免将旧型号系统支持推广至新卡。主图按实物参考生成，细小丝印有重绘，接线与元件识别以正式资料为准
- 实际本地交互：产品菜单键盘展开显示新卡、Escape 关闭；选型器 Mini PCIe + CAN FD/485 返回新卡 US$99；新详情语言切换保留查询参数及规格锚点，浏览器后退恢复；中文手机菜单开关/Escape 均正常。桌面 Shop 三款摄影风格与价格列已目视核对
- 已合并：[PR #25](https://github.com/xilume/xilume.github.io/pull/25)，代码 head `8cafcad13cde4a71991261df3fef514fd6ad52ee`；[PR CI](https://github.com/xilume/xilume.github.io/actions/runs/40956421774) 与 [main CI](https://github.com/xilume/xilume.github.io/actions/runs/40956541744) 均成功，合并 SHA `86294c6cd313b86d85029aaff3a66c2468a05d9d`
- 已正式部署：Cloudflare Pages `b30b75f8-2fe1-4274-8c5b-7d4ad2925183` 于 2026-10-29 14:19:37 PDT（21:19:37 UTC）报告 success，[固定部署](https://b30b75f8.xilume.pages.dev/)。实际构建日志确认该 main SHA、指定构建命令及 230 文件 / 72 HTML / 55 可索引页 / 3175 引用，正式别名包含 `xilume.co` 与 `www.xilume.co`
- 已线上文件核验：68 个本轮发布资源全部 HTTP 200、MIME 正确、内容匹配构建；HTML 仅允许已知 Cloudflare 空 beacon 注入及相邻换行，未忽略其他内容差异；图片/JS/CSS 与源产物一致。4 类维护路径返回 404。双语新卡 Product/Offer 均 USD 99.00、2 CAN FD、6 RS-485 和两条 DB9 线，线上付款配置 false / 三链接 null
- 已实际线上浏览器验收：同样 14 路由 × 1440×1000 / 390×844 共 28 项均无横向溢出、图片加载失败或误启付款；首次快速检查的 6 项尚未加载完图片，在等待 network idle 后复核全部正常。购买预览与联系预填均 US$99.00，错误/警告日志为空。实际从中文详情点击采购选项再进入联系购买，正确带入新卡与单价，未提交表单
- 本地另检查 900×1000 平板宽度的双语详情、嵌入式分类及 Shop，共 6 项均无溢出，分类/Shop 正确为两列。正式桌面详情截图与主图/制作说明保存于该任务交付目录；本轮没有进行真实支付、实际发货或新增型号驱动验收

## 2026-10-28 接口选型卡片与芯片批号（正式发布已验证）

- 基线 main `6b3d387`，独立分支 `codex/catalog-photography-batch-20261028`；用户要求截图中的选型页整齐统一、XL1326-A 芯片具备实物批号，沿用既有直接发布授权
- 已修改双语 `/products/interface-conversion/` 三款卡片：统一浅冷灰摄影背景、16:10 完整图片、卡片文字/价格/底部信息对齐；同套图同步至双语嵌入式模块与 USB 工业通信列表，英雄图和详情工程图保留
- 已新增 XE826 标准图与 DualCANFD 批号图；后者主芯片按既有公开官方参考图保留 Xilume、XL1326-A、263AA1 三行。Shop/购买预览同步批号图和 catalog 缓存版本，产品参数、价格与付款配置保留
- 已本地测试：10 维护工具测试、12 语言断言、26 联系场景、22 Shop 检查、40 Stripe 离线回归及 catalog 语法检查通过；构建 225 文件 / 70 HTML / 53 可索引页 / 3038 引用通过
- 已实际本地 Chrome 验收：双语接口选型、嵌入式列表、USB 通信列表、Shop 和 Mini 购买预览共 10 路由 × 1440×1000 / 390×844，加两种语言选型页 900×1000，共 22 项，无图片缺失、横向溢出或误启付款；三卡标题、接口、价格、页脚位置对齐，图片 contain 完整显示，手机断点实际确认一列、平板为等宽两列；独立图片与差异审查通过
- 已合并：[PR #23](https://github.com/xilume/xilume.github.io/pull/23)，head `865775deece167d2b88abb5291f0f893db019e5e`；[PR CI](https://github.com/xilume/xilume.github.io/actions/runs/40822267836) 全部成功，合并 SHA `29919283231f13a2fc19576177cd3ba5c68ec6e3` 的 main build 也成功
- 已正式部署：Cloudflare 对上述 SHA 报告 Deployed successfully，部署 `1872394d-8d7b-4872-abf7-79ceb3d35026`，[固定部署](https://1872394d.xilume.pages.dev/)
- 已线上文件核验：本轮 16 个改动发布资源全部 HTTP 200、MIME 正确并匹配构建；两张新 WebP、catalog JS 与新增 CSS 字节一致，12 HTML 仅存在既有 Cloudflare module beacon 注入，无其他差异
- 已实际线上浏览器验收：同样 22 项全部通过，三卡桌面等宽384px且接口/价格/底部信息对齐，手机单列347px、平板三卡均等宽412px；图片均完整 contain、加载成功，无整页横向溢出、误启付款或浏览器错误。正式页面桌面/手机截图与带批号原图保存于任务交付目录
- 验证边界：以公开实物参考图校对主芯片型号/批号与产品主要结构；生成图细小焊点/丝印存在重绘，不将风格图描述为实物像素级认证，不代表库存批次承诺

## 2026-10-28 Shop 产品摄影统一（正式发布已验证）

- 基线 main `a0db121`，独立任务分支 `codex/shop-product-photography-20261028`；用户明确要求统一产品展示并补充正确的 XL1326-A 丝印，沿用既有测试后直接发布授权
- 已新增两张商店专用 ImageGen 棚拍图：同尺寸 1586×992、浅冷灰背景、左上柔光、自然接触阴影、正面为主的视角；Mini PCIe 主芯片采用既有官方图中的 Xilume / XL1326-A 标识，Octant 保留原图顶部字标方向
- 已修改：双语 Shop 图片及分享图、购买预览 catalog、统一图片底色与 16:10 容器、相关缓存版本；原详情页工程图片、价格和付款配置保留
- 已本地测试：10 维护工具测试、12 语言导航断言、26 联系场景、22 Shop 检查、40 Stripe 离线回归及 catalog 语法检查通过；构建 222 文件 / 70 HTML / 53 可索引页 / 3032 本地引用通过
- 已实际本地浏览器检查：中英商店与两款购买预览共 6 路由 × 1440×1000 / 390×844 两视口，12 项均无横向溢出、图片缺失或付款入口误启用；两张图片均完整显示，主芯片型号已目视核对，无浏览器错误日志；独立差异审查通过
- 已合并：[PR #21](https://github.com/xilume/xilume.github.io/pull/21)，head `c6483c2e4319fb2dbcbcd44b57ca653b91398124`；[PR CI](https://github.com/xilume/xilume.github.io/actions/runs/40817225594) 全部成功，合并 SHA `fb4287a174b4bb2ba3b0aa4affaba85c6b24d989` 的 main build 也成功
- 已部署：Cloudflare Pages 对上述合并 SHA 明确报告 Deployed successfully，部署 `4adfa2fa-4a46-4cc9-addc-a6906b67b1aa`，[固定部署](https://4adfa2fa.xilume.pages.dev/)
- 已线上核验：正式域名本轮 11 个改动发布资源全部 HTTP 200、MIME 正确且内容匹配；两张 WebP 与 3 个 CSS/JS 字节精确，6 个 HTML 仅多出既有 Cloudflare module beacon 与一个注入换行。首次严格属性规则未接受 type=module，定位实际差异后仅重验 6 个 HTML，通过；未忽略其他内容差异
- 已实际线上浏览器验收：同样 6 路由 × 1440×1000 / 390×844，共 12 项均显示本轮版本、两张完整图片，无横向溢出、加载失败、浏览器错误或付款入口误启用；正式商店桌面与中文手机截图保存于任务交付目录。该视觉修改不构成新增搜索排名或实际询盘效果证据

## 2026-10-28 通信模块与接口芯片获客改进（正式发布已验证）

- 用户明确授权直接实施并部署，面向全球、优先美国与中国，聚焦通信模块采购和接口芯片 OEM 设计；电池业务退出主要推广入口，保留旧 URL 与资料
- 基线：main `9ab9535`，独立任务分支 `codex/qualified-leads-20261028`，保护其他工作区，未改产品参数、价格、品牌、下载包、域名或付款配置
- 已修改：双语首页可见类别 H1 和两条选型路径、四项手动产品选择、导航/页脚/产品目录/应用与方案定位；三款模块首屏、选型问答、集成限制和产品询价链接；新增 XL1326 / XL1326-A 中英独立器件页及资料内链
- 已修改：Contact 六项产品白名单与四种意图，保留已有草稿、不复制任意 URL 内容、无访客输入日志；新增样品与 OEM 类型、直接邮箱及点击复制；既有必填规则、原生 POST、验证码与自动确认配置保留
- 已修改：标准款产品首屏可直接进入带型号的采购/报价咨询，保留原 Shop 购买查看入口；Shop 手工下单说明与实际付款关闭状态一致，无虚构库存、运费、交期或付款能力
- 已测试：10 维护工具测试、12 语言导航断言、26 联系场景、22 Shop 检查、40 Stripe 离线安全回归；220 文件 / 70 HTML / 53 可索引内容页 / 3032 本地引用通过，四个新器件 URL 及互惠语言链接进入 sitemap
- 已实际浏览器验收：Chrome 1440×900 与 390×844，26 路由 × 2 视口共 52 项，无整页横向溢出、已加载图片失败或缺失 H1；抽查首页与新器件页视觉，实际产品→样品询盘、型号/意图预填、英中 query 保留、复制邮箱、手机菜单、空邮箱阻断通过
- Search Console 当前账户已只读核实核心 Mini PCIe 产品 URL 为已索引。实际查询日期范围、排名和相关性另存于本任务非公开交付记录，未把用户的业务数据或账户信息提交到公开仓库
- 验证边界：未发送真实询单邮件、未执行验证码、未测试中国网络、未启用付款；历史实际收件不扩大成本轮新收件证据。网站部署和搜索引擎重新处理不等同已获得有效询盘
- 已推送并合并：[PR #19](https://github.com/xilume/xilume.github.io/pull/19)，最终 head `de3b53ae316cc2501c3a81807dcd717b290210a3`；[PR CI](https://github.com/xilume/xilume.github.io/actions/runs/40756870842) 全部成功；合并 SHA `08b97ca8329fded48be8ab651a35f89dab68e5b4`
- 已正式部署：Cloudflare Pages 对合并 SHA 报告 Deployed successfully，部署 `9ff1e40a-36b9-40b8-b792-da9a0f5b21a8`，[固定部署](https://9ff1e40a.xilume.pages.dev/)；[main CI](https://github.com/xilume/xilume.github.io/actions/runs/40757010638) 全部成功
- 已线上文件核验：正式域名 220/220 发布文件均可达并匹配，103 个字节精确、48 个仅 CRLF 规范化、69 个 HTML 仅多出既有 Cloudflare 统计 beacon；6 类维护/未知路径均为真实 404。初次比对对托管 beacon 和 .nojekyll 换行未规范化，已定位真实差异后仅重验70个受影响文本文件，未忽略其他网页差异
- 已线上实际浏览器验收：正式域名14路由 × 1440/390两视口，共28项通过，无整页横向溢出、已加载图片失败、缺失H1或旧共享脚本；中英Contact均显示正确产品与意图上下文。官网首页与中文手机询盘截图保存于任务交付目录，不加入公开仓库
- 已搜索提交：Google Search Console 明确返回 Sitemap submitted successfully，新 sitemap 含53个内容URL（新增4个器件语言URL），待Google周期处理；请求/提交成功不等同已经索引或排名提升，新器件索引尚未确认


## 2026-10-22 Stripe 上线准备与安全加固（真实收款保持关闭）

- 基线 main：`8bc0ea81aa9bcea46642470876b7aba31b07e1c9`；独立分支 `codex/shop-payment-readiness-20261022`，没有覆盖已有修改
- 认证只读核验：当前连接只有 Xilume sandbox、livemode=false；两款既有 Product / Price / Payment Link 均 active 且为测试模式，SKU 对应正确，USD 一次性价格为 6999 / 19900 美分，分别对应网站 69.99 / 199.00 美元
- 两个测试链接均为单行商品、数量 1，未配置可调数量，使用 Stripe hosted confirmation；美国收货地址采集明确仅作示例，未设运费，automatic_tax=false，tax_behavior 未指定，商品 tax_code 为空；这些不是正式销售决策
- sandbox 的 webhook endpoints 列表为空；现有仓库无订单后端。发票开关不能证明收据邮件已送达，联系表单确认也不是付款确认
- 已修改：独立付款开关（false）、原始 URL 严格校验、重复 SKU 付款目标拦截、只读 Stripe 金额/商品/模式核验工具、离线回归、受影响脚本版本及上线说明。两个公开链接继续 null，保留网站外观、价格和联系购买入口
- 已测试：22 项 Shop 检查、40 项 Stripe 核验工具测试、10 项维护工具测试、12 项语言断言、8 项联系表单场景、13 个发布 JS 语法检查；构建仍为 216 文件 / 66 HTML / 49 可索引页 / 2756 引用；diff 空白检查通过。两个认证 sandbox 对象快照也通过新校验器
- 验证边界：新 CLI 的直接持钥网络请求未执行；公开双语 Shop 内容读取确认当前价格与联系购买提示，但浏览器连接未完成，未声称本轮桌面/手机交互通过。没有 Stripe 成功/失败/取消/异步付款、收据实收或真实扣款测试
- 必须由本人完成：选择实际正式商户及国家/主体类型、真实商户/身份资料和税号、Stripe 要求的身份核验、银行验证及条款声明；由本人确认可售库存、配送国家/运费/发货时间、退款保修隐私政策及税务决定
- 尚缺工程：签名验证的付款 webhook、持久订单记录、按 Session 去重/并发与重试处理、异步支付结果处理、通知及实际端到端验收。未部署新后端、数据库或通知服务
- 已推送并合并：[PR #17](https://github.com/xilume/xilume.github.io/pull/17)，代码 head `192ec459817dab7e36d40b883ca887f13d4fdda1`，合并 SHA `819e624a81ae3cfd9d4990fb5fd7140c79f3d352`；[PR CI](https://github.com/xilume/xilume.github.io/actions/runs/39873375758) 与 [main CI](https://github.com/xilume/xilume.github.io/actions/runs/39873435744) 全部成功，新 Stripe 离线核验步骤实际执行成功
- 已部署：Cloudflare Pages 对该合并 SHA 的官方 check 于 2026-10-22 16:43:47 PDT（23:43:47 UTC）报告 Deploy successful，部署 `2d7adb68-8b44-4b48-bdcb-7778f13eb058`，[固定部署](https://2d7adb68.xilume.pages.dev/)。主分支重新读取确认 checkout=false、两个链接 null。此记录不将部署成功等同于付款上线
- 线上验证边界：双语 Shop 公开页面内容读取仍为原价和联系购买；本轮未完成线上 JS 字节对比、真实桌面/手机交互或 Stripe 端到端付款验收。真实收款仍关闭，没有启用订单后端
- 详细对象检查、本人事项和验收矩阵见 `WEBSITE_SHOP.md`；本轮未创建或更改 Stripe 对象、未发送邮件、未填写未知商户/库存/配送资料

## 2026-10-11 正式官网已切换至 Cloudflare Pages Free

- 本机 Chrome 现有登录会话完成部署及 DNS 操作，Cloudflare 身份经用户菜单核对；GitHub App 仅获 `xilume/xilume.github.io` 仓库访问。未读取或导出浏览器 Cookie、密码，未购买套餐
- 生产项目 `xilume`，仓库、框架 None、仓库根目录、`python scripts/build-site.py && python scripts/check-site.py _site`、仅 `_site` 输出、main 生产与指定迁移预览均保持已核实设置
- 实际生产部署：`52de383d-dd44-4d86-b2ff-80e300ae5c24`，SHA `d8a34910f473ef75cb4b6d9aeff461bb6a705c26`，日志 2026-10-11 17:23:04 PDT（2026-10-12 00:23:04 UTC）成功。此提交只更新维护文档；网站产物与通过 PR CI 的版本相同，216 文件 / 66 HTML / 49 可索引页 / 2756 引用
- 实际同 SHA 预览：`f09109af-047a-468e-b175-f744fe7fa8af`，日志 17:21:11 PDT 成功，[固定预览](https://f09109af.xilume.pages.dev/)，[迁移分支别名](https://codex-cloudflare-20261011.xilume.pages.dev/)。最新 Shop HTTP 响应头实测 `X-Robots-Tag: noindex`；此前完整预览 HTTP、资源与浏览器验收继续有效
- DNS 委派 17:21 PDT 生效：父区和 Cloudflare / Google 递归均为 `maisie.ns.cloudflare.com`、`zeus.ns.cloudflare.com`。Pages 激活向导只将四条旧网站 A 与旧 www CNAME 改成两个 proxied CNAME `xilume.pages.dev`；最终区有 7 条记录，MX / SPF / DKIM / DMARC / Google 验证共 5 条逐值保留且 DNS only。两家递归与两台 Cloudflare 权威均核对通过，父区 / 递归无 DS，符合 Dynadot 后台 DNSSEC `Not Set`
- 域名注册商与邮箱仍为 Dynadot。完整账户 CSV、所有 UI 配置、邮箱自动记录及旧 NS 备份保存在公开仓库外，未把自动扫描或公共 DNS 当作完整备份；初始扫描遗漏 DKIM 已补齐
- Pages `xilume.co` 与 `www.xilume.co` 均在 17:35 PDT 的账户 UI 明确 Active / SSL enabled，Universal SSL 已 Active 覆盖 apex 与 `*.xilume.co`，Always Use HTTPS 为 On。[正式官网](https://xilume.co/) 和双语 Shop 均已从 Cloudflare 返回经核对的发布内容；HTTPS 证书正常验证，无浏览器安全警告绕过
- `www to xilume.co` 为 301 动态跳转、保留路径与查询串；精确匹配 www 并排除 `/.well-known/acme-challenge/`，避免拦截 Pages 的 HTTP 证书验证。首次普通 www 流量实测通过；随后发现验证路径被旧表达式重定向，依照官方调试说明补充例外，最终规则状态 Active。17:32:52 PDT 定向 5 项复核通过：普通中英路径 HTTP/HTTPS 仍准确 301，随机 HTTPS ACME token 返回真正 404、无 Location；随后账户 UI 于 17:35 PDT 明确 www Active / SSL enabled，实际验证成功的依据为该账户状态
- 正式域名验收 17:30 PDT 完成：216/216 文件 GET 200 且内容匹配（111 字节精确、105 文本只规范化 CRLF）；所有二进制图片和软件下载字节匹配；6 类未知 / 维护路径真实 404，双语错误页与 meta noindex 正常；9 项 HTTP→HTTPS / www→apex / SKU 查询保留通过
- 正式隔离 Chrome 桌面 / 手机：28 项页面/视口及 7 项交互全部通过，无横向溢出、页面 JS 错误或已加载图片失败；双语 Shop/购买入口、语言 SKU/query/hash/返回、手机菜单、联系预填/必填阻断正常。没有安装下载软件，部分长页延迟图未滚动加载，二进制资源匹配另验
- Cloudflare 默认 Email Address Obfuscation 初次改写 51 HTML；已关闭这一新加入的公开邮箱改写，保留现有 mailto 链接和产物。仅重验受影响的 51 HTML，全部恢复匹配；其余已过测试未无故重跑
- 双语表单源配置、原生 POST、验证码、自动确认与各自固定 `_url` 在新托管核对正常。唯一授权实收测试发生在此前的相同正式来源域名，业务 Inbox 已实收，Gmail 自动确认进入 Spam、自动确认邮件 Reply-To 已核实为 `contact@xilume.co`；切换后没有第二次发送，不把配置检查称为新托管的再次送达测试
- 付款仍未启用：只有 `livemode=false` 的 sandbox，两个公开链接 null，正式 Shop 明确联系购买。Stripe 成功 / 取消 / 失败付款流程未测试，没有创建正式订单或真实扣款。待用户选择 / 连接正式商户并亲自完成商户与银行验证，确认可售库存、配送范围/运费、发货条件、退款政策、实际商户资料与税务配置后，再接入平台可靠确认的付款
- 旧 GitHub Pages 发布 workflow 在 Shop 合并前已改为只检查；原部署与 DNS 回退依据保留。后续 main 网站改动由 Cloudflare Git 自动部署，不将带 Shop 的 main 再发布至旧托管；必要回退见 `WEBSITE_CLOUDFLARE.md` 与历史发布说明
- 下方为各阶段历史快照，曾出现的“待委派 / 待迁移 / 未合并”不表示当前状态

## 2026-10-11 正式来源单次邮件实收（托管切换仍待委派）

- 用户明确授权一次测试询单和对应自动确认，并在本机完成 FormSubmit 验证码；仅提交一次，没有重试或追加发送
- 17:10 PDT：Dynadot `contact@xilume.co` 的 Inbox 实际收到该测试，邮件正文包含唯一测试标记、已批准的测试名称与 Other 类型；没有以 HTTP 200 或回到首页代替收件证据
- Gmail 实际收到自动确认，时间 17:10:29 PDT，From 为 FormSubmit `autoresponse@formsubmit.co`，Reply-To 为 `contact@xilume.co`；Gmail 对 FormSubmit 发送域的 SPF / DKIM / DMARC 均判 pass，但邮件被归入 Spam，不能称为到达普通收件箱。未修改用户邮件标签或过滤规则
- 本次测试发生在正式域名仍提供旧站、Pages apex 尚未关联期间，验证的是不变的正式来源和 FormSubmit/Dynadot 邮件服务，不证明已切换至 Cloudflare；未再次提交同一测试
- 未验证：业务邮箱直接外发 SMTP、询单原始 Reply-To（原文查看被浏览器客户端阻止）、中文实际提交与其他收件人的分类；没有把此轮实收扩展成完整邮件服务审计
- 后台 Free / renew 提示不再作为邮箱不能收件的推断；本轮已取得实际业务收件证据，未购买、续费或改动邮箱方案
- 维护记录 `abca300ece0febf04ae9535fc74babccdd396909` 也已由 Cloudflare main 部署成功：`1c8f0b99-8123-4628-81c4-f9091562eef6`，2026-10-11 17:09:34 PDT（2026-10-12 00:09:34 UTC）；此提交只改维护文档，网站产物不变。预览 `7a2001d2.xilume.pages.dev` 同 SHA，Shop 实测 noindex

## 2026-10-11 Cloudflare main 已部署，DNS 委派已提交（域名激活等待中）

- 已合并：[PR #16](https://github.com/xilume/xilume.github.io/pull/16)，最终 head `b79110d72158d8abd6077aac46dfd40895e8af04`；[最终 PR CI](https://github.com/xilume/xilume.github.io/actions/runs/38185779724) 成功，合并 SHA `ad4778f280c9f0949be18da53ba99035cafaa235`
- 旧发布已停用：main 的 `.github/workflows/pages.yml` 仅检查，已移除 GitHub Pages artifact 上传、deploy job 和 Pages / ID-token 写权限；保留全部测试、构建及 JS 检查，不将 Shop 发布至旧托管
- Cloudflare 项目 `xilume` 正式 main 部署成功：`9b2fb074-acfb-4f38-a716-edd6cc83471e`，SHA `ad4778f280c9f0949be18da53ba99035cafaa235`，日志 2026-10-11 23:55:18 UTC 成功；[正式 Pages 地址](https://xilume.pages.dev/)，[固定部署](https://9b2fb074.xilume.pages.dev/)。指定构建、Python 3.12.14、216 文件产物均已核实
- 最新迁移预览：`57d1d41d-26c3-46af-9abd-bd66028f2d9d`，SHA `b79110d72158d8abd6077aac46dfd40895e8af04`，[固定预览](https://57d1d41d.xilume.pages.dev/)，[分支别名](https://codex-cloudflare-20261011.xilume.pages.dev/)。新生产 / 预览定向核验 33/33 通过；网站文件与先前验收完全一致。完整 216 文件和 28 项桌面/手机验收范围见下方
- 完整 DNS 备份已保存于公开仓库外：账户实际 CSV 与全部 UI 行吻合（6 条显式记录，TTL 300，DDNS 关闭）；同时保存真实 `Dynadot Email Hosting` 模式及其 4 条自动邮箱记录，组合清单为 10 条。明确保留 MX、SPF、DKIM、DMARC、Google 验证、www 和旧 NS，未把扫描 / 公共查询当作完整账户导出
- DNS 对账：Cloudflare 两台权威服务器的 10 条记录全部与组合备份一致；网站 A / www 目前均为 DNS only，继续指向原 GitHub Pages，以便区域激活期间保留当前网站。邮件记录 DNS only，注册商和邮箱供应商仍为 Dynadot，没有购买套餐
- 委派提交：2026-10-11 16:59 PDT 已在 Dynadot 保存 `maisie.ns.cloudflare.com` 和 `zeus.ns.cloudflare.com`，后台 DNSSEC 明确 `Not Set`，父区无 DS；没有禁用既有 DNSSEC。17:02 PDT 的父区和两家递归查询仍为旧 Dynadot NS，Cloudflare UI 仍等待激活，不把注册商保存误写为正式站切换完成
- www 跳转已在 Cloudflare 准备：规则 `www to xilume.co`，精确匹配 `www.xilume.co`，301 至 `concat("https://xilume.co", http.request.uri.path)`，保留 query。当前 DNS only 流量不会应用该规则；待 Pages 关联及证书就绪后再启用对应代理并实际验证
- 尚未完成：Pages UI 当前要求区域激活后才能关联 apex，`xilume.co` 的新 Pages 绑定、正式流量切换、custom-domain HTTPS 与新规则实测仍待委派生效；当前正式域名仍由旧站提供，不能宣称官网已迁移完成
- 邮件：保留已有业务邮箱与全部相关 DNS；后续已完成授权的一次业务实收与自动确认核对，结果及 Spam / Reply-To 边界见上方。Dynadot 旧详情页的 Free / renew 提示未引发购买或方案变更；直接外发及新托管来源仍未验证
- 支付：未启用。连接仍仅为 `livemode=false` sandbox，两个链接为 null，公开 Shop 仅联系购买；正式商户选择、商户/银行验证、可售库存、配送国家/运费、退款政策及税务配置未完成，未做真实扣款或 Stripe 成功 / 取消 / 失败流程实测
- 回退依据：原网站部署与 DNS 组合备份均保留；必要时恢复记录 / 原 NS `ns1.dyna-ns.net`、`ns2.dyna-ns.net`，不 reset main 或覆盖其他修改。重新启用旧 workflow 前必须移除商店并按旧站构建验收，不能直接将已含 Shop 的 main 再部署到 GitHub Pages

## 2026-10-11 本机接管与 Cloudflare 预览验收（正式域名待切）

- 已 fetch：`main` 仍为 `c36772cd269089f891943d9fec6fa0a31f0a4861`，两个任务远端分支仍为 `6519fac3304d851f70bfe5d9d2428a5dbed03708`，未覆盖其他修改
- 已确认：本机 Chrome 的现有 Cloudflare 登录会话可用；GitHub App 已仅安装至 `xilume/xilume.github.io`，用户在本机完成 GitHub 重新验证
- 已创建：Cloudflare Pages 项目 `xilume`，生产分支 `main`，None / 仓库根目录，构建 `python scripts/build-site.py && python scripts/check-site.py _site`，输出 `_site`；两环境 `PYTHON_VERSION=3.12.14`
- 初始 main 已部署至 `xilume.pages.dev`，部署 `91d32f6b-e302-41f2-aad4-815bd19fb39b`，SHA `c36772cd269089f891943d9fec6fa0a31f0a4861`，没有绑定生产域名
- 迁移预览成功：部署 `530c650d-b40a-467c-bf87-f2b85266446b`，SHA `7745ed6c98ea88d26fd2acbb2c1ed89df14ee422`；[固定预览](https://530c650d.xilume.pages.dev/)，[分支别名](https://codex-cloudflare-20261011.xilume.pages.dev/)。日志显示 Python 3.12.14、指定构建命令、216 文件 / 66 HTML / 49 索引页 / 2756 引用，2026-10-11 23:47:11 UTC 发布成功
- 预览 HTTP：两个域名的页面抽查响应头均含 `X-Robots-Tag: noindex`；216 文件全部 200 且与构建匹配（111 字节精确匹配，105 文本仅规范化 CRLF）；两个域名各 6 类未知/维护路径均 404，返回双语错误页且 meta noindex，不回退首页。Cloudflare 在 404 上未附 noindex 头，因此错误页的 meta 同样保留
- 已本地验证：Python 3.12.14 / Node 24.19.0；10 工具测试、12 语言断言、8 联系场景、12 Shop 检查和 13 JS 语法检查通过；216 文件 / 66 HTML / 49 可索引页 / 2756 引用
- 实际本地隔离 Chrome：14 路由 × 1440px / 390px，共 28 检查，无横向溢出、页面 JS 错误或已加载图片失败；购买回退、双语 SKU 切换、query/hash/返回、手机菜单、联系预填和空邮箱校验通过；没有表单 POST 或扣款
- 实际 Cloudflare 预览隔离 Chrome：同样 28 项页面/视口检查及 7 项交互通过，覆盖双语首页/Shop/两款购买/产品/下载/联系、语言 SKU/query/hash/返回、手机菜单和联系预填/校验；无横向溢出、页面 JS 错误或已加载图片失败。部分长页延迟图片仍未滚动展示，文件匹配已另验；软件下载未安装，表单未 POST，实际邮件送达仍未验证
- DNS：Cloudflare Free zone 已创建但未切 nameservers；自动扫描只得 9 条记录且遗漏实际 DKIM，尚未获得 Dynadot 完整后台导出，不能视为备份。两家公共解析器与直接权威查询仍为 Dynadot NS、GitHub Pages A 和 Dynadot MX；父区 DS 查询未见 Answer，注册商 DNSSEC 状态尚待后台核对。Pages UI 要求区域激活后才能绑定 apex
- 支付：重新列出 Stripe 连接后只有 sandbox，`livemode=false`；尚未确认正式商户，两个付款链接继续为 null，网站仍仅联系购买
- main / 旧托管：未合并 Shop、未改生产 DNS；本分支将旧 GitHub Pages workflow 改为仅检查，并保留全部回归/构建检查及 Node 24，不上传或部署。合并前仍需确认最终 PR CI 和新托管验收

## 2026-10-11 Cloudflare Pages 迁移准备（暂存与 DNS 待验）

- 授权：用户已明确同意迁移至 Cloudflare 并注册账户；此前仅使用 GitHub Pages 的托管约束已被本次决定取代，保留仓库、域名与业务邮箱
- 基线：Shop 草稿 PR #16 的 `588bca7`；独立 worktree / 分支 `codex/cloudflare-20261011`
- 已修改：新增双语根 `404.html` 并加入发布白名单，避免 Cloudflare Pages 将未知及维护路径按 SPA 回退到首页；新增迁移说明并更新授权记录
- 构建设置：继续使用现有 `python scripts/build-site.py && python scripts/check-site.py _site`，发布目录 `_site`，不发布仓库根目录，不引入框架、Functions 或账户配置文件
- 已测试：10 项维护工具测试、12 项 Shop 检查及 artifact 检查通过；216 文件 / 66 HTML / 49 可索引页 / 2756 本地引用。产物共 81,778,876 字节，最大文件 13,878,469 字节，符合 Pages Free 的 20,000 文件与单文件 25 MiB 限制；根 404 存在、维护源文件未混入，diff 空白检查通过
- 验证边界：本地检查不证明 Cloudflare 的 HTTP 状态、预览页面视觉效果、域名证书、DNS 生效或邮箱收发；这些仍须在实际暂存站与正式域名分别验证
- 发布状态：本轮修改仅用于迁移暂存，未合并 main；现有 GitHub Pages workflow 保持原样。Cloudflare 身份验证过程中浏览器超时，登录结果未确认；尚未取得项目或部署成功记录，未执行 DNS、正式托管切换或邮箱改动
- 付款状态：未改 Stripe 付款链接，仍为 null；托管迁移不等于真实收款已启用。迁移步骤见 `WEBSITE_CLOUDFLARE.md`，付款接入见 `WEBSITE_SHOP.md`

## 2026-10-11 Shop 与托管付款入口（待上线）

- 基线：`c36772cd269089f891943d9fec6fa0a31f0a4861`；独立分支 `codex/shop-checkout-20261011`，保留其他工作区的未提交修改
- 已修改：中英文 Shop、逐款购买确认页、全站导航/页脚入口、两款商品原有购买 CTA、询单商品预填；沿用 Dual Mini PCIe CAN FD USD 69.99 与 Octant USD 199.00
- 付款状态：Stripe 尚未连接，两个公共付款链接均为 null；页面明确未开通在线付款，仅提供联系购买；未创建商户、付款、订单、登录账户、运费或库存承诺
- 已测试：12 项 Shop 状态/安全检查、10 项维护工具测试、12 项导航断言、8 项现有联系表单检查、JS 语法通过；构建 215 文件 / 65 HTML / 49 可索引页 / 2749 本地引用；共享同步二次运行无变化
- 浏览器验证：未完成实际桌面/手机视觉与交互验收，环境没有可用的受支持浏览器预览；离线检查不替代浏览器与 Stripe 端到端付款测试
- 发布边界（草稿创建时）：GitHub Pages 官方 usage limits 明确排除电商网站；当时尚未确认其他托管方案，因此保存为独立分支/草稿 PR，不合并 main、不部署，不改域名或 DNS。后续 Cloudflare 迁移授权与进度见本页上方
- 已推送：草稿 [PR #16](https://github.com/xilume/xilume.github.io/pull/16)，网站代码提交 `344b65bbb6a633b4bd223bf860a9390c42aa62f7`；远端 Git 树与本地检查内容完全一致
- 已通过远端检查：[PR run 38171665240](https://github.com/xilume/xilume.github.io/actions/runs/38171665240) 全部 build 检查成功，artifact 上传与 deploy 均 skipped；未合并 main、未部署、未做线上功能验证
- 接入及后续操作见 `docs/WEBSITE_SHOP.md`，不能将草稿代码与 CI 通过称为上线或收款成功

## 2026-09-25 Contact 自动确认邮件

- 基线：`0bab0fbef061565362d99bb376e55edf0365929e`；独立 worktree / 分支 `codex/contact-autoreply-20260925`，保留原工作区未提交图片修改
- 已修改：中英文 Contact 增加用户提供的英文 `_autoresponse` 文案、显式启用 reCAPTCHA；移除不支持自动回复的 AJAX 路径，使用原生 POST，保留校验、蜜罐和输入内容
- 已测试：8 项联系表单场景、10 项维护工具测试、12 项导航断言、Contact JS 语法与构建检查通过；205 个文件、61 HTML、47 可索引页面、2445 站内引用；共享同步未产生额外差异
- 浏览器边界：本地 Playwright 缺少 Chromium 可执行文件，Cloud Browser 访问本地预览被 ERR_BLOCKED_BY_CLIENT 拒绝；未完成本地实际浏览器提交或移动端视觉检查，计划发布后核对正式页面
- 已推送与合并：[PR #14](https://github.com/xilume/xilume.github.io/pull/14)，源提交 `01758cf74d773a85ee57b6eef1e008ef670e3ad1`，PR build run `36211039696` 成功；合并提交 `f40420e1a291cdf4dfabbe782ad2dc56738fccb7`
- 已部署：[正式发布 run 36211107137](https://github.com/xilume/xilume.github.io/actions/runs/36211107137)，build 与 deploy 均成功，2026-09-26 02:16:01 UTC 完成
- 已线上验证：中英文 Contact HTML 与 Contact JS 返回 200 且逐字节匹配审查产物；四个维护路径均 404。正式浏览器确认两页显示提交说明、加载新版脚本、空表单被邮箱必填校验拦截；中文桌面截图未见布局问题，英文桌面无横向溢出。浏览器日志只观察到扩展 metadata 报错，不归因为网站
- 验证限制：浏览器只读 DOM 对隐藏 input value 进行了省略，因此确认文案/验证码值以线上 HTML 精确匹配与本地 HTML 解码核对为证据。没有完成真实表单 POST、验证码挑战、实际确认邮件收件或 Reply-To 检查；已请用户从自有邮箱提交一次作端到端验证。未完成手机浏览器视觉检查


## 2026-09-19 产品结构化数据修复

- 核对基线：`56d71c3dec05c8c08d343901a2bf7112b3da5ebc`；独立分支 `codex/product-schema-fix-20260919`，起始工作树干净
- 实时核对：DualCANFD 中英文页已有 `Offer`，价格为 USD 69.99；Octant 中英文页已有 `Offer`，价格为 USD 199.00，均与可见价格一致，未改动这四页。截图里的 DualCANFD 最后抓取日期为 2026-08-24，不能代表当前源码
- 已修改：XE826 中英文询价页由缺少报价/评价的 `Product` 改为 `WebPage`，保留名称、描述、图片、语言、canonical 和四级 `BreadcrumbList`；仅更新两页 sitemap 日期，不改变页面正文、价格、库存、图片或购买入口
- 已测试：新增检查先在未修复 artifact 上准确报告两项 XE826 错误；修复后 10 项维护测试、12 项语言导航断言、40 项离线联系表单场景通过，205 文件 / 61 HTML / 47 可索引页面 / 2445 本地引用通过。共享页面同步无额外修改
- 回归保护：发布检查增加 Product 必填信息和报价数值/币种基本检查；测试覆盖双语价格标记与可见售价一致，以及询价页保留面包屑而不发布无报价的 Product
- 已推送与合并：[PR #12](https://github.com/xilume/xilume.github.io/pull/12)，源提交 `2b3c76435eb4aea85bba574ae826bc2c20921dfd`；PR 检查 run `35465502946` 全部通过，合并提交 `c78aa66866c31eec52b88aedb638ec1bde380f5b`
- 已部署：[正式发布 run 35465547772](https://github.com/xilume/xilume.github.io/actions/runs/35465547772) 的 build 与 deploy 均成功，2026-09-19 19:50:25 UTC 完成
- 已线上验证：2026-09-19 19:51:40 UTC，六个中英文产品页、双语首页、双语下载页和 sitemap 共 11 个 URL 均 HTTP 200 且逐字节匹配构建产物；DualCANFD 与 Octant 报价标记正确，XE826 只含 WebPage 和 BreadcrumbList。四个维护路径的原 URL 与刷新查询 URL 均为 404
- 后续：在 Search Console 的该问题页面点击 Validate Fix，等待 Google 重新抓取与验证；本轮没有提交 Search Console 验证，不能据网站上线声明搜索报告已经清除
- 验证边界：基本结构检查不替代 Google 富媒体测试或 Search Console 验证；本轮不编造评论、评分、库存或 XE826 售价，没有视觉/交互改动，不声称完成新的浏览器视觉验收或 Google 重新抓取

## 2026-09-15 XL1326-A 官方丝印与下载图片

- 来源：用户指定官网首页芯片区为正确参考，要求修正接线图并提供可下载图片
- 已修改：中英文产品页共用 `images/dualcanfd-xl1326a-db9-official-marking.png`；左下方 QFP 丝印为带弧线的 Xilume 字标、`XL1326-A`、`2634A1`，参考 `images/chip-family-hero-xl1326-v4.webp` 中下方 XL1326-A 芯片
- 下载文件：已提供同一图像的独立 PNG，1254 × 1254，1,477,805 字节；SHA-256 `9639930c15636c92b739c727f533285151f88809e57a7238d99920e5108e4622`
- 已测试：双人目视核对丝印内容、位置、透视与主要构图；共享页面同步无额外修改；205 个发布文件、61 HTML、47 索引页、2445 本地引用通过；[PR #10](https://github.com/xilume/xilume.github.io/pull/10) 检查 run `34957110136` 全部通过
- 已推送与部署：源提交 `a310c6ff1faaf120e2cc76fcec9af2f8f9c18317`，PR #10 已合并；正式提交 `9b6baea4c3f85b54aeced52f5285245492416dd4`，[发布 run 34957155965](https://github.com/xilume/xilume.github.io/actions/runs/34957155965) 的 build 与 deploy 均成功
- 已线上验证：中英文产品 HTML 与新版图片 HTTP 200，逐字节匹配本地构建；四个维护路径返回 404；实际浏览器截图确认中英文配件区显示新图，图片加载尺寸 1254 × 1254，无页面横向溢出
- 验证边界：本轮仅图片引用更新，未重新测试手机视口；图片编辑对极细小 PCB 字符略有重绘，该图为产品展示图，不能作为电路设计、引脚或实物批次验收依据

## 2026-09-15 DualCANFD 板卡接线图修订

- 来源：用户指出上一版接线照片中的板卡款式不正确，并提供实际 Xilume CAN 卡正面照片，要求更换板卡、补充 Xilume / XL1326-A 丝印和翻新外观
- 已修改：中英文产品页共用新图片 `images/dualcanfd-xl1326a-db9-connection-v2.png`，1254 × 1254；主控丝印位于左下方方形芯片，保留两条 DB9 转接线、适配板和金属扩展片
- 图片处理：按用户参考进行图像编辑，清理外观；已人工核对主要板卡布局、黑色接口方向和主控标识。该图为经编辑的产品展示图，细小 PCB 字符与引脚形状不作为接线或设计尺寸依据
- 页面布局、既有配件/资料清单、软件包、价格、Logo 与正式域名未变
- 已测试：构建产物 204 文件、61 HTML、47 索引页、2445 本地引用通过；图片与主控标识人工检查通过；PR #8 检查 run 34956114357 全部通过
- 已推送与部署：[PR #8](https://github.com/xilume/xilume.github.io/pull/8) 已合并，发布提交 `e73ec4a9f264a2214aebb42e846be3e96d622ca9`，正式 run `34956177201` build 与 deploy 均成功
- 已线上验证：中英文产品 HTML 与新版图片均 HTTP 200，逐字节匹配本地构建；Cloud Browser 截图确认中文官网加载新图，右侧黑色接口与左下角 Xilume / XL1326-A 标识可见，原页面布局保持
- 本轮未重复手机视口检查（未改布局），也未将生成图中的细小元件细节当作实物尺寸/电路验收；上一轮资料内容上线记录保留在下方


## 2026-09-15 DualCANFD 配件与资料更新

任务分支：`codex/dualcanfd-accessories-resources-20260915`；基线 main：`ea6bd8b0238042ef4466ba6ca358070002b4cb3b`

- 已修改：中英文 DualCANFD 产品页增加随附全高扩展挡板、两条 DB9 转接线、用户提供的真实接线照片与四项资料目录；产品指南增加包装清单及资料说明；下载页增加资料入口
- 名称：使用常见的 DB9（9 针 D-sub）表述用户所称 DP9 接口；英文资料面板翻译目录标签，并在英文指南保留原始中文文件名对照
- 资料边界：本轮只收到配件照片和目录截图，没有收到完整手册与 SDK 文件；完整资料入口指向联系页面，现有驱动和上位机下载保留原文件、版本与校验值
- 已测试：6 项维护工具测试、12 项语言导航断言、40 项联系表单场景通过；构建产物 203 文件、61 HTML、47 索引页、2445 本地引用通过；共享页面同步无额外修改
- 已审查：独立审查指出新锚点滚动偏移与现有全局偏移叠加，已移除新偏移；其余中英文内容、链接和 CSS 未发现阻断问题
- 浏览器限制：本轮 Cloud Browser 拒绝访问本地 HTTP 与 file URL，未完成发布前实际视觉验收；未通过替代浏览器绕过访问限制，正式 HTTPS 官网可访问，发布后核对新增内容与实际显示
- 已推送与合并：[PR #7](https://github.com/xilume/xilume.github.io/pull/7)，提交 `746f1644abccde967a9c80f315c04f1f6dbd655a`，PR 检查 run `34954876220` 通过；合并提交 `0c9e44775ee9882b68c669b7b73126ec1774bb3d`
- 已部署：[正式发布 run 34954919155](https://github.com/xilume/xilume.github.io/actions/runs/34954919155) 于 2026-09-15 09:53:06 UTC 完成，结果 success
- 已线上验证：2026-09-15 09:54:09 UTC，六个中英文页面、CSS 与配件照片均 HTTP 200 且逐字节匹配构建产物；中英文首页及现有驱动包可访问，四个维护路径均 404
- 实际浏览器：1363px 桌面检查中英文资料面板和英文配件照片，图片 naturalWidth 为 1024，未见页面横向溢出；配件、资料锚点点击正常，中英文切换保留 #resources，资料说明入口到达 #support-package；中文与英文指南的新增清单可读
- 验证限制：当前 Browser 未提供手机视口调整入口，手机实际视觉验收未完成；未安装驱动或运行 SDK；日志出现浏览器扩展的 metadata 错误，未将其归因于网站。预发布本地视觉访问限制如上，线上桌面已另行验证


更新日期：2026-09-08

任务：新增中英文 Contact 快捷联系表单

阶段：PR #5 已合并并正式部署，线上文件验证通过；用户确认正式来源激活后，官网实际表单提交已被服务接受

## 本轮快捷联系状态

起始 main 为 `3d258dd6ecb7df5ec979bb52f7c3b7b35bdb6d59`，独立分支 `codex/contact-form-20260908`。开始时工作树干净，远端一致；本轮没有改动既有产品事实、价格、Logo、域名、发布平台或私人邮箱配置。

| 状态 | 本轮结果 |
| --- | --- |
| 已修改 | `contact/index.html`、`zh-cn/contact/index.html`、`contact/contact.css`、新增 `contact/contact.js`；双语快捷咨询、默认询价、姓名选填、一个工作日内回复、业务邮箱和电话备用入口 |
| 已测试 | 40 个表单场景、6 个维护工具测试、12 项导航断言通过；201 文件、61 HTML、47 索引页、2419 本地引用通过；实际浏览器桌面与手机预览、双语切换、必填拦截、待激活内容保留和本地预览来源激活后中文提交成功 |
| 已推送 | 是，提交 `44507f85edb406899bed3b75c152d9eadfcf1e3d` 经独立审查和 [PR #5](https://github.com/xilume/xilume.github.io/pull/5) 合并；[PR 检查 34227021768](https://github.com/xilume/xilume.github.io/actions/runs/34227021768) 全部通过，PR 部署 skipped |
| 已部署 | 是，网站提交 `1514a1d5db94f8dfb762f425e0292897fc437894`；[正式发布 34227206441](https://github.com/xilume/xilume.github.io/actions/runs/34227206441) 于 2026-09-08 12:38:46 UTC 成功完成，build、artifact 上传和 deploy 均成功 |
| 已线上验证 | 线上 201 文件均 200、116 文本资源与审查产物一致（CRLF 归一化）、6 类维护路径原 URL 和刷新 URL 均 404；正式页面显示新版表单。用户确认正式来源激活后，`https://xilume.co/contact/` 真实浏览器提交显示服务已接受 |

用户取消私人邮箱转发关系核验，仅要求发往 `contact@xilume.co`；本轮遵循该决定。用户已确认点击首封表单激活，本地预览来源的实际中文提交得到服务接受，按钮恢复和内容清空，控制台无 error/warn。正式来源另经用户确认激活并在官网提交成功；未读取实际收件邮件，不将服务接受写成收件箱送达或私人转发已证实。服务资料、实现与限制见 `WEBSITE_CONTACT.md`。

线上文件核验时间为 2026-09-08 12:41:32 UTC，错误为零；正式浏览器首次提交返回待激活提示，用户随后确认最新官网来源已激活，重试后显示“Your message has been submitted. Our team will reply by email within one business day.”。本地预览成功不代替正式来源激活，固定 `_url` 也不能当作实际来源已激活的证据。正式浏览器连接较慢，已分步通过截图与状态反馈完成实际填写和提交验收。

本轮实际投递使用清楚标明网站验收、无需回复的消息，仅发往公开业务邮箱；没有访问客户邮件、安装邮件软件或核查私人邮箱转发关系。线上二进制仅核对可达，未安装或重新核定内容；未完成跨 Safari/Firefox、无 JavaScript 托管提交及验证码挑战的实机测试。最新维护记录由纯文档分支保存，不再次触发网站部署。

## 上一批维护发布记录（已完成）

以下保留首轮审计修复与 PR #3 的历史证据；其中 200 文件等统计属于上一批发布，不代替本轮状态。

## 授权与工程

2026-09-08 用户进一步明确“你以后修复完要发布到 xilume.co 这个官网上”。这已授权本次发布及后续常规维护在测试后合并、部署并验证官网，不再每批重复请求发布许可。本次已按此授权统一 Pages Source 并发布 PR #3。Logo、产品参数、价格、域名、大规模删除及超出任务范围的配置改变仍不能擅自实施。

- 仓库：`xilume/xilume.github.io`；origin：`https://github.com/xilume/xilume.github.io.git`
- 修复分支：`codex/site-maintenance-fixes-20260908`；发布验收文档分支：`codex/release-verification-20260908`
- 修复提交：`0b1c828ae617b6fb10749b82b08b2036093ed36e`；[PR #3](https://github.com/xilume/xilume.github.io/pull/3)。后续补充状态、长期发布授权和仅文档变更不重复部署的过滤规则
- 起始 main：`d188871c2d226d8b2ca5bc73fa85d11d67047d55`；实际网站发布提交：`322902a62883e701a2c348ced358e73e07146972`。发布后的纯文档提交不改变网站产物
- 首轮文档工作已保留；原始交接文件夹保持本地参考，不整体提交
- 当前工作树已完整检出，包括视频、PDF 和下载包；补齐的 12 个文件均核对固定提交 Git blob 哈希。历史仍为浅克隆
- 没有修改产品参数、价格、型号、Logo、域名、下载文件内容、路由或四页搜索图片预览策略

## 已修改

| 编号 | 修复及文件 | 当前结果 |
| --- | --- | --- |
| A1 | `scripts/site_files.py`、`build-site.py`、`check-site.py`、`test-site-tools.py`；`.github/workflows/pages.yml`；README | 沿用网站白名单，构建真实 `_site` 并检查；PR 只测试，main 发布前检查。后台 Source 已统一为 workflow，生产发布成功；6 类维护路径原 URL 与刷新查询 URL 均为 404 |
| A2 | `scripts/sync-site-chrome.py` | 明确 UTF-8 读写；跳过构建产物和原始交接资料；Windows 默认 cp936 下可运行 |
| A3 | `solutions/index.html`、`zh-cn/solutions/index.html` | CTA 与现有目标 H1 对齐：Xilume CAN FD Control Center / 熙联迈 CAN FD 控制中心；没有更改软件正式产品定义 |
| A4 | `zh-cn/solutions/index.html`、`zh-cn/downloads/index.html` | 英文 TraceBox 入口标注“英文详情”/“英文”；保留现有页面与下载 |
| A5 | `site.js`、`scripts/test-language-navigation.cjs` | 语言链接随当前 query/hash、章节点击和前进后退更新；无中文详情的 TraceBox 仍回中文下载总览，不携带无效章节 |
| 维护 | `.gitignore`、`AGENTS.md`、README、`docs/` | 保存规则、审计、发布步骤与本次状态，忽略构建产物、缓存和原始交接目录 |

共享资源缓存版本为 `20260908-maintenance1`。47 个普通页面已同步；逐文件与基线比对，HTML 差异仅为版本字符串及上述四处文案替换。同步后再次运行输出 `Synchronized 0 pages`。未重做视觉设计。

## 已测试

- `python scripts/test-site-tools.py`：6 项正反例全部通过；含默认 cp936 / UTF-8 模式关闭时的真实中文写入、幂等、robots 保持、输出路径保护、源缺失保护、断链/缺文件/缺锚点/维护文件混入检测
- `node scripts/test-language-navigation.cjs`：12 项断言通过；双语、编码后的查询参数、hashchange、popstate、无翻译回退覆盖。执行完整 site.js 的最小 DOM 测试，浏览器另验
- `python scripts/build-site.py` 与 `python scripts/check-site.py _site`：200 文件、61 HTML、47 可索引页面、2425 次站内引用通过；含 sitemap/canonical/hreflang、JSON-LD、manifest、发布范围和四页 robots
- 产物中全部 8 个 JavaScript 文件通过 Node 语法检查
- `_site` 本地 HTTP：200 个发布文件全部 200；README、AGENTS、维护 docs、脚本、原始交接和 `.git/config` 六个代表性禁止路径全部 404
- 实际浏览器：桌面 1440×900、手机 390×844；双语首页、Octant、接口芯片页面宽度检查，无整页横向溢出、未见已加载图片失败。双语 Solutions、中文 Downloads 入口已检查
- 实际交互：章节点击后切换语言保留 query/hash；浏览器前进/后退更新语言目标；手机菜单打开、Escape 关闭、点导航后关闭；TraceBox 切中文回下载总览
- 桌面及手机软件入口已截图目视检查；键盘焦点边框可见；抽查浏览器控制台无 error/warn
- 接口芯片页面本地生产视频可解码（1920 宽，readyState 4，无 media error），暂停按钮实际生效
- 独立审查未发现阻断问题；额外路径保护探针通过。符号链接动态探针受 Windows 权限限制未执行，拒绝逻辑已静态审阅
- GitHub Actions [run 34200632257](https://github.com/xilume/xilume.github.io/actions/runs/34200632257)：修复提交的 PR build 成功，工具测试、语言回归、构建、产物与 JavaScript 检查全部成功；Pages artifact 上传和 deploy 均明确 skipped

测试命令及复用流程见 README。预览真实产物使用 `python -m http.server 8000 --bind 127.0.0.1 --directory _site`。

## Pages 配置与发布步骤

此前只读 API 确认 `build_type: legacy`、源为 main 根目录，解释了首轮发现的动态根目录部署。2026-09-08 07:53:30 UTC（北京时间 15:53:30），已仅提交 `build_type: workflow` 并 GET 核实成功；`cname: xilume.co` 与 `https_enforced: true` 保持。API 仍返回历史 source 的 main / 字段，不能把它误读为切换失败，实际发布类型已是 workflow。

具体步骤见 `WEBSITE_RELEASE.md`。最终 PR 检查 run `34202565901` 成功后，PR #3 于 2026-09-08 合并；正式 push 运行 [34202648965](https://github.com/xilume/xilume.github.io/actions/runs/34202648965) 于 08:06:11 UTC（北京时间 16:06:11）完成，build、artifact 上传与 deploy 全部成功。同一网站提交只观察到此预期自定义发布运行，无新增动态根目录部署。更新 AGENTS、README 或 docs 的纯文档 main 提交不重复部署；PR 仍执行检查。

## 发布状态

| 状态 | 本轮结果 |
| --- | --- |
| 已修改 | 上述代码、文案、缓存版本、检查流程与维护文档 |
| 已测试 | 本地自动检查、HTTP、实际浏览器、独立审查及上述 GitHub PR CI 通过 |
| 已推送 | 是，PR #3 已合并至 main；通过 GitHub Git Data API 核对远端与本地 tree/commit。发布验收记录单独以纯文档分支合并，不重复部署 |
| 已部署 | 是，xilume.co；发布提交 322902a62883e701a2c348ced358e73e07146972，生产 run 34202648965 成功 |
| 已线上验证 | 是，200 文件可访问、115 文本资源与本地构建一致、6 类维护路径 404，线上 DOM 确认新版脚本和文案；交互复测限制见下文 |

## 尚待验证及后续

- 2026-09-08 08:08:14 UTC 完成线上 HTTP/内容核验：全部 200 文件 HEAD 200；115 个文本资源刷新 GET 与本地 artifact 逐字对应（仅规范化 CRLF）；6 类维护路径在原 URL 和带刷新查询的 URL 上均 404。二进制仅验证可达，未执行软件或重新核定内容
- 实际官网 DOM 已确认 `site.js?v=20260908-maintenance1`、中文 Control Center 名称和 TraceBox 英文提示，抽查无整页溢出或已加载图片失败。随后浏览器连接多次超时，未在正式站再次完成菜单/前进后退等点击；同一代码的本地浏览器交互及 Node 回归此前通过，不将其写成线上点击通过
- 实体设备参数、认证、兼容性与价格未重新核定；软件包未安装运行，签名未验证，不为未知事项编造结论
- 未做全部 SKU 图片人工比对、完整无障碍审计、跨 Safari/Firefox/实体手机测试、性能基准或 Search Console 验收
- 已见页面没有需要立即大改的布局故障。审美改善继续按具体页面、小批次、桌面/手机对比验收推进
- 没有创建定时巡检、后台持续运行或自动发布任务

首轮交接和只读审计历史保存在 `WEBSITE_AUDIT.md`；本状态记录反映最新已完成工作。回退本批使用针对本批提交的 revert，保留原始基线与其他工作；不得 reset main 或整站恢复旧交接包。
