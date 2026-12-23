# The Web interface

English | [中文](webui.zh.md)

What the user sees and what the user does. The web interface renders the state the interface
server pushes, and sends back what the user chose — an approval, a cancellation, a session
switch.

It is not inside the harness process. It connects through the protocol, on equal footing with
a command-line client, and it cannot bypass it.

`eutopia-webui` is the component this repository ships.

## Scope

This document covers what the web interface is, what it may and may not do, and where its
boundary lies. It does not describe how an interface is implemented, and it does not cover
visual design — the choice of framework, of rendering strategy and of styling is an
implementation decision, not a contract. It does not cover the protocol it speaks, which
belongs to the protocol repository, nor the server that pushes state to it, which is
`eutopia-ui-server`, nor the shell that may carry it, which is `eutopia-desktop`.

## The web interface decides nothing on the user's behalf

An approval, a cancellation, a session switch — each originates from the user, passes
through the web interface, and reaches the harness.

**A decision the interface made is a decision nobody asked for.** The user chose; the
interface carried the choice; the harness acted. A decision it made on its own is a claim
about what the user wanted that nobody made.

**The interface does not decide what a user may do.** Whether an approval is required, and of
whom, is the execution layer's question. It presents what it is asked and returns what the
user chose.

## The interface infers no state beyond the stream

It displays what the harness pushed. A "thinking" indicator the interface invents is not part
of the protocol, and neither is any other state the harness did not send.

**An interface that guesses is an interface that lies.** A state shown without the harness
having said it is a claim about the harness that nobody made.

## The interface talks to the interface server only

**Every read and every write goes through the interface server's routes.** The browser calls
its own origin (`/api/...`) and subscribes to its own event stream (`/events`); it names no
harness address, and it opens no connection to anything else.

**The server, not the browser, speaks the protocol.** A route the browser calls is one the
server turns into a protocol method; an event the browser sees is one the server pushed.
The interface does not assemble JSON-RPC frames of its own.

**The browser holds no credentials.** A connection is authenticated at the server; the
interface carries no token, no header and no cookie of the harness's making.

## A missing capability is a protocol gap

The interface needs something the protocol does not carry. There are two routes:

| Route | Method |
|:--|:--|
| Correct | Add a method to the protocol |
| Forbidden | Read the harness's internal state |

**The second is forbidden outright.** A feature that can only be built through a back door
means the protocol is missing a capability. Add the protocol, not the back door.

## One interface, several hosts

The browser and the desktop shell share this code. The desktop build differs only in its
shell: a host providing a window and local file access.

**A feature built here reaches both.** That is the point of sharing: one interface, several
hosts.

## Where a surface is extended

**A surface has slots, and a contribution fills one.** A slot is named by path —
`<domain>.<entry>.<hole>`: `tool.call.toolview`, `conversation.input.activity`,
`sidebar.panellist.actions`. A feature contributes to a slot; it does not import another
feature's component.

**The slot contract is framework-free data.** A slot carries a name, a kind and its data; the
renderer binds that data to whatever draws it. That is what lets the same contract be honoured
by this interface and by a later native one — a contribution is described once and rendered
wherever the contract is implemented.

**A contribution is a client module.** A plugin adds code (an ES module) that registers itself
into a slot; the interface loads it and renders it. A data-only contribution needs no module.

## A long conversation is paged

**The interface asks for another page when the reader reaches the edge of the one it has.**
`session/attach` and `session/history` answer one page at a time, with a `cursor` pointing at
the oldest entry of that page and `has_more` saying whether earlier ones exist.

**The page's cursor is the interface's anchor, not the harness's.** The interface asks for
earlier items with the `cursor` the last page carried; a `reset: true` reply means the
history changed under it, and the interface reloads from the start rather than stitching two
versions together.

**An empty page ends it.** The interface stops asking once `has_more` is false: it does not
poll for more.

## A new session is opened from the interface

**The interface names the session's opening; the server allocates its identifier.** A new
conversation sends `session/new` and shows the identifier and the capability set the reply
carries.

**A session is opened, never guessed.** The interface does not mint, derive or carry over an
identifier from a session it closed: reopening yields a new one.

## Settings show the deployment's configuration

**A settings section reads and changes the deployment's configuration through the protocol.**
`config/describe` answers the components the deployment configures, and `config/set` changes one
field of one of them — [Configuration](https://github.com/Astra-Lab-Group/eutopia/blob/master/docs/reference/configuration.md).
The interface asks the interface server's proxy of those two methods and keeps no copy of the
values: what it shows is the last thing the harness answered.

**A credential is shown as present or absent, never as its value.** `config/describe` answers
that a credential is set; the interface shows that, and a change replaces it with the new value
the user typed. No field the describe answered as a presence is ever pre-filled.

**Interface settings are not deployment configuration.** The theme a renderer shows and where
the reader last stopped are the interface server's own state; they never travel through
`config/describe` or `config/set`, and the settings surface shows only the deployment's.

## Version and connection facts are on the main surface

**What a reader is talking to is visible without opening settings.** Four versions exist and
are shown: the harness's, the interface server's, the shell's (where a shell carries the
interface), and the WebUI build's. The WebUI build is shown only on hosts that have one — a
browser, a shell — never invented for a host that does not.

**Compatibility is judged on harness against client, not on the server.** A client compares
the harness version it reached with its own and says so when they differ; the interface
server's version is diagnostic, never a compatibility gate. A difference is reported, not
hidden, and never blocks the reader from working.

**A connection names its backend.** The interface shows which backend it is connected to,
what state that backend's machine reports, and lets the reader choose among backends where
more than one is configured. What the machine reports is what the backend answered; the
interface invents no health state.

## What this component does not decide

It does not decide which instance, model or identity a session uses — those are values the
composition carries, and the interface passes them on.

It does not decide how the state reaches it. Rendering the stream, holding the connection
and pushing updates are the server's work; the interface receives and displays.

## Composition

`webui` is named in the composition alongside the server that serves it, so a deployment
reached only through a command line carries no interface at all; a terminal interface is a
different component (`eutopia-tui`), not this one in another form.

## The obligation it carries

The layer this belongs to is necessary: a complete agent can be reached from a window or a
browser. `webui` ships with the harness, and it has no "disabled" configuration — a
deployment that runs no interface names no `webui`, rather than switching the component off.
