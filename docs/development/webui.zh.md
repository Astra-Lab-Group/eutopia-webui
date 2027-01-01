# 开发 WebUI

[English](webui.md) | 中文

如何构建、测试和给界面加样式。这是一篇 how-to：它假设有一份检出，并使用仓库声明的 Guix
开发环境；它不复述契约（那是 [WebUI](../reference/webui.zh.md)）。

## 范围

下面的命令作用于本仓库的一份检出。它不描述界面服务端如何提供这份构建
（`eutopia-ui-server`），也不描述桌面外壳如何承载它（`eutopia-desktop`）。

## 顺序：先文档，再测试，再实现

一次改动从文档开始，并在实现之前就被证明：

1. **一句契约**——什么必须为真，写在 `docs/reference/webui.zh.md`（双语对：同改
   `webui.md` 与 `webui.zh.md`，然后 `python3 scripts/verify-pairing.py --write`）。
2. **一条断言**——把这句话作为可执行检查重述进 `test/invariants.scm`。行为缺席时它失败。
3. **实现**——让那条断言变绿的最小改动。

直接写实现的改动没有留下它为何存在的记录；先写代码再写测试只是把代码重述一遍。
三步中的每一步之后都跑一次 `make check`。

## 工具链是 pnpm，锁文件就是声明

Node 依赖图由 `package.json` 声明，并由 **`pnpm-lock.yaml` 冻结**——它是 Guix 在 npm 世界
的补充：Guix 钉工具链（Node、pnpm、Python），pnpm 钉包图。两者都入库，都不手改。

仓库的 Guix 开发环境提供 GNU Make、Node 24、pnpm 12.16.1 和 Python。若公开的
`astra-guix` 检出目录位于本仓库旁边，请这样进入环境：

```sh
guix shell -L ../astra-guix -D -f guix.scm -- make check
```

进入该环境后，下面是正常的开发循环：

```sh
pnpm install --frozen-lockfile      # CI 与全新检出运行的那条：有漂移就拒绝
pnpm add <pkg>                      # 同时修改 package.json 与锁文件
make check                          # 文档 + 断言 + 构建
```

**锁文件不一致会让构建失败。** 加了依赖没重锁、或者手改锁文件，是复现性缺陷——与没钉的
Guix 包属于同一类。`--frozen-lockfile` 就是那道检查。

**依赖不无缘无故进来。** 渲染器是 React，构建器是 Vite（各一条，记在这里）；再多的包
就是一个设计决策，不是一句 import。

## 在隔离的 Chromium 环境中验证一轮任务

在 Linux 上准备 Node 24、Guile 3 和 harness 所需依赖、Bubblewrap，以及由**测试环境提供的
Chromium Headless Shell**。按 harness 验收套件的目录结构，把相关源码仓库放在本仓库旁边。

浏览器可执行文件必须显式注入，不能回退到宿主机：

```sh
EUTOPIA_BROWSER=/opt/test-browsers/chromium-headless-shell make browser-check
```

runner 可以把 `EUTOPIA_BROWSER` 指向一个 wrapper，由它提供固定浏览器的动态库及其他隔离环境变量。
wrapper 和浏览器二进制属于 runner 镜像或测试缓存，不从宿主桌面安装，也不由项目猜测。若需保留截图，
请将 `BROWSER_ARTIFACTS` 指向新目录。

测试会构建界面，启动仅监听本机的适配器和独立的 harness，并使用新的浏览器配置目录。
只有模型使用脚本。模型只请求终端执行固定命令，不会把用户输入作为命令执行。
测试展开调用，逐一核对调用与结果，再比较刷新前后的对话。缺少依赖时，这个独立的
集成测试目标会失败；单独运行 `make check` 不能证明浏览器中的行为正确。

浏览器目标还会覆盖多客户端边界：独立会话、两个标签页连接同一会话、观察者取消被拒绝、
历史回包延迟、审批期间收件人断开、同时回答，以及网络中断后的恢复。排查某一个场景时，
测试还会从一个完成两轮的对话创建分支，核对原会话与分支历史，再通过可编辑的替代输入
回退第二条用户消息。
可运行 `node test/browser/turn.mjs <scenario>`；场景名为 `shared-answer`、`shared-cancel`、
`slow-attach`、`disconnect`、`recipient-disconnect`、`answer-race`、`network-recovery`、
`fork-and-rewind`、`attachment-round-trip`、`attachment-cancel`、`model-choice`、`input-modes`、
`approval-preset`、`projects`、`turn-state`、`rail-collapse`、`language-and-navigation` 和
`responsive-and-validation`。
这些都是页面的真实交互，不是由驱动器直接发送 HTTP 业务请求。

`projects` 覆盖完整的归属流程：空项目不画标题；行的菜单只列出部署持有的项目；从自己的行
移出的会话会被列在该项目下；标题上带着“在项目中新建会话”的控件；在那里开的会话从一开始就
属于它；移出的会话仍被列在自己的分组里。`turn-state` 覆盖运行中的轮次是什么样：一行就是一行、
菜单在它旁边；空闲的会话不提供取消；运行中的会话在输入框上方说出来、并把该行标为 `working`；
轮次结束时那行字也随之消失。

`language-and-navigation` 覆盖读者自己的设置与表面的键盘、命名契约：中文消息原样往返；
在设置里选的语言与主题会被记下并在刷新后保留；读者离开的会话与视图在刷新后重新打开；
跳转链接是第一个 Tab 停靠点；每个可见控件都有名字；没有小于 24px 的控件；设置字段由
自己的 label 命名。`responsive-and-validation` 覆盖窄视口与 200% 缩放（无横向滚动、左栏是
默认关闭的浮层）、纯空白输入（发送按钮禁用）、2000 字符输入（不被截断）、以及从管理页
选择会话（对话回到前面）。

附件场景通过浏览器选择文件，按协议片大小分片上传，把引用随消息发送，再刷新会话并下载同一份
字节。`attachment-cancel` 场景在后续分片期间取消上传，并检查暂存内容已清理，不留下不完整上传。

`test/browser/accept-deployment.mjs` 把同一个浏览器指向一个已经在服务读者的部署，而不是测试夹具：
它把 URL 作为参数，从 `EUTOPIA_USER` / `EUTOPIA_PASSWORD` 读取账户与口令（部署的账户是部署自己的，
所以这里不写死任何东西），并检查登录、消息往返、读者选择的语言与主题、刷新后恢复的视图，以及在
该来源上的键盘与命名契约。

## 技术栈

| 关切 | 选择 | 为什么 |
|:--|:--|:--|
| 语言 | TypeScript | 项目树里唯一的新增 JS 系语言；浏览器跑 JS |
| 渲染器 | React | 生态（流式 markdown、diff）与跨宿主共享的心智模型 |
| 构建 | Vite | 快、配置少，邻近项目用的也是它 |
| 样式 | 纯 CSS + 自定义属性 | token 就是数据；不在规格与像素之间再压一层 CSS-in-JS |

**桌面外壳不是本仓库的关切。** 网页与桌面客户端共享这份代码；外壳是套在它外面的一扇窗
（`eutopia-desktop`）。

## 槽位契约不在这里

表面被扩展的位置由 `eutopia-ui-server/docs/reference/slots.md` 固定：槽有名字、基数、范围
与种类；贡献是数据，需要行为时再加一个模块。本仓库**实现**那份契约——不复述它。新的槽
先在那里提。

## 设计 token 就是 DESIGN.md

`DESIGN.md` 是颜色、字体、间距、形状与组件的单一真相来源；`DESIGN-explained.md` 承载理由
与偏离。`src/styles/tokens.css` 是它的手写 CSS 形态——规格导出 JSON，不导出 CSS。

```sh
npx -y @google/design.md lint DESIGN.md     # 必须报 0 errors
```

**组件的值活在 `DESIGN.md`，经由 `tokens.css` 到达 CSS。** 组件里写裸 hex 或一次性间距值
就是违背规格；规格里缺一个值就把它补进规格（组件的属性白名单：`backgroundColor`、
`textColor`、`typography`、`rounded`、`padding`、`size`、`height`、`width`；变体是单独的
条目，绝不嵌套）。

**深色模式是一个 token scope**，不是第二份样式表：把成对的中性色换成它们的 `dark_` 对应项；
语义集（状态、焦点）保持不变。

## 目录

```
src/
  main.tsx            入口：挂载界面
  App.tsx             外壳：会话列表、流、输入框、请求卡片
  api.ts              界面服务器的路由，即浏览器调用的那些
  stream.ts           /events 订阅（session/update、session/request）
  conversation.ts     流折叠成对话（纯函数，有断言）
  slots.ts            槽位契约，作为数据
  i18n.ts             界面自己的话，按它使用的语言分列
  theme.ts            读者的主题：跟随系统、固定浅色、固定深色
  remember.ts         标签页在刷新后记得的会话、页面与视图
  styles/tokens.css   DESIGN.md → CSS 自定义属性（亮 + 暗）
test/
  contract.test.ts    契约的条款，作为对源码的断言
  slots.test.ts       槽位契约，作为断言
  conversation.test.ts  流折叠，作为断言
  i18n.test.ts        字典：一个键在两种语言都有，缺键显示键本身
  theme.test.ts       主题选择写入 data-theme，跟随系统则不设该属性
  remember.test.ts    刷新记得什么，损坏的记录读作没有
DESIGN.md             token 规格（单一真相来源）
DESIGN-explained.md   这些 token 为什么是这样，以及本表面在哪偏离
```

**有意思的逻辑放在纯函数里。** 把更新折叠成对话、按 `seq` 去重、接续一段 delta——这些都不需要
浏览器，所以它是一个带自己断言的模块。React 外壳只负责调用这些函数。
