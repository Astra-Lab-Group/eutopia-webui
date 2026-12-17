# Eutopia WebUI

The interface itself: what the user sees and what the user does.

| Component | Responsibility |
|:--|:--|
| [`eutopia-webui`](reference/webui.md) | The web interface: what the user sees and what the user does |

The interface decides nothing on the user's behalf, infers no state beyond the stream, and
reaches past no protocol. One interface serves several hosts: the browser and the desktop
shell share this code.

The choice of framework, of rendering strategy and of styling is an implementation
decision, not a contract.
