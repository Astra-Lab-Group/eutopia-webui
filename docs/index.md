# Eutopia client

The interface itself: what the user sees and what the user does.

| Component | Responsibility |
|:--|:--|
| [`eutopia-client`](reference/client.md) | The interface itself: what the user sees and what the user does |

The client decides nothing on the user's behalf, infers no state beyond the stream, and
reaches past no protocol. It serves both form factors: the web build and the desktop build
share this code.

The choice of framework, of rendering strategy and of styling is an implementation
decision, not a contract.
