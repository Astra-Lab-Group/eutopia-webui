# Working agreement

Read this before changing anything in this repository. It states what must stay true, not how to
do a task.

## What this repository is

`eutopia-client` — the interface itself: what the user sees and what the user does.

The design this implements is [Eutopia's architecture](https://github.com/Astra-Lab-Group/eutopia).

## Hard rules

1. **The client is not inside the harness.** It connects through the protocol, on equal
   footing with a command-line client, and it cannot bypass it. A feature that needs the
   harness's internal state means the protocol is missing a capability — add the capability
   to the protocol rather than reaching past it.
2. **The client decides nothing on the user's behalf.** An approval, a cancellation, a
   session switch originates from the user, passes through the client, and reaches the
   harness. A decision the client made is a decision nobody asked for.
3. **The client infers no state beyond the stream.** It displays what the harness pushed.
   A "thinking" indicator the client invents is not part of the protocol, and neither is
   any other state the harness did not send.
4. **The client does not decide what a user may do.** Whether an approval is required, and
   of whom, is the execution layer's question; the client presents what it is asked and
   returns what the user chose.
5. **The client is the interface for both form factors.** The web build and the desktop
   build share this code; a feature built here reaches both.
6. **The choice of framework, of rendering strategy and of styling is an implementation
   decision, not a contract.**
7. **`master` receives nothing but merges.** Work on `feature/<topic>`, merge into
   `development`, reach `master` through a pull request.
8. **No private topology in committed content.**

## Document rules

- Type first: reference states *what*, explanation states *why*, how-to states *steps*.
- Each document has a scope section stating what it fixes and at what granularity.
- Links, never copies. Mermaid for diagrams.

## Commits

- Signed; the identity is in `AGENTS.local.md`.
