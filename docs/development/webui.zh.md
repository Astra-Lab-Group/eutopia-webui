# 开发 WebUI

[English](webui.md) | 中文

如何构建、测试和给界面加样式。这是一篇 how-to：它假设有一份检出，并且机器上有
[pnpm](https://pnpm.io)；它不复述契约（那是 [WebUI](../reference/webui.zh.md)）。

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

```sh
pnpm install --frozen-lockfile      # CI 与全新检出运行的那条：有漂移就拒绝
pnpm add <pkg>                      # 同时修改 package.json 与锁文件
make check                          # 文档 + 断言 + 构建
```

**锁文件不一致会让构建失败。** 加了依赖没重锁、或者手改锁文件，是复现性缺陷——与没钉的
Guix 包属于同一类。`--frozen-lockfile` 就是那道检查。

**依赖不无缘无故进来。** 渲染器是 React，构建器是 Vite（各一条，记在这里）；再多的包
就是一个设计决策，不是一句 import。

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
  styles/tokens.css   DESIGN.md → CSS 自定义属性（亮 + 暗）
test/
  contract.test.ts    契约的条款，作为对源码的断言
  slots.test.ts       槽位契约，作为断言
  conversation.test.ts  流折叠，作为断言
DESIGN.md             token 规格（单一真相来源）
DESIGN-explained.md   这些 token 为什么是这样，以及本表面在哪偏离
```

**有意思的逻辑放在纯函数里。** 把更新折叠成对话、按 `seq` 去重、接续一段 delta——这些都不需要
浏览器，所以它是一个带自己断言的模块。React 外壳只负责调用这些函数。
