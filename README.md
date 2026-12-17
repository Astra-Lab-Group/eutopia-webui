# Eutopia WebUI

The web interface: what the user sees and what the user does. It renders the state the
interface server pushes, and sends back what the user chose — an approval, a cancellation, a
session switch.

It is not inside the harness process. It connects through the protocol, on equal footing with
a command-line client, and it cannot bypass it.

| Component | Responsibility |
|:--|:--|
| `eutopia-webui` | The web interface: what the user sees and what the user does |

The contract for this component is in [`docs/reference/`](docs/reference/), in English and
Chinese, with a record that keeps the two sides in step.

## 中文

Eutopia 的 Web 界面：用户看到什么、用户做什么。它渲染界面服务器推送的状态，
并把用户所选的——一次批准、一次取消、一次会话切换——传回去。

**它不在 harness 进程里。** 它经由协议连接，与命令行客户端平起平坐，**而且绕不过它**。

| 组件 | 职责 |
|:--|:--|
| `eutopia-webui` | Web 界面：用户看到什么、用户做什么 |

本组件的契约在 [`docs/reference/`](docs/reference/)，中英双语，并有记录文件保持两侧同步。
