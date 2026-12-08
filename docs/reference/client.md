# The interface itself

What the user sees and what the user does. The client renders the state the interface
server pushes, and sends back what the user chose — an approval, a cancellation, a session
switch.

The client is not inside the harness process. It connects through the protocol, on equal
footing with a command-line client, and it cannot bypass it.

`eutopia-client` is the component this repository ships.

## Scope

This document covers what the client is, what it may and may not do, and where its boundary
lies. It does not describe how an interface is implemented, and it does not cover visual
design — the choice of framework, of rendering strategy and of styling is an implementation
decision, not a contract. It does not cover the protocol it speaks, which belongs to the
protocol repository, nor the server that pushes state to it, which is `eutopia-ui-server`,
nor the shell that may carry it, which is `eutopia-desktop`.

## The client decides nothing on the user's behalf

An approval, a cancellation, a session switch — each originates from the user, passes
through the client, and reaches the harness.

**A decision the client made is a decision nobody asked for.** The user chose; the client
carried the choice; the harness acted. A decision the client made on its own is a claim
about what the user wanted that nobody made.

**The client does not decide what a user may do.** Whether an approval is required, and of
whom, is the execution layer's question. The client presents what it is asked and returns
what the user chose.

## The client infers no state beyond the stream

It displays what the harness pushed. A "thinking" indicator the client invents is not part
of the protocol, and neither is any other state the harness did not send.

**A client that guesses is a client that lies.** A state shown without the harness having
said it is a claim about the harness that nobody made.

## A missing capability is a protocol gap

The client needs something the protocol does not carry. There are two routes:

| Route | Method |
|:--|:--|
| Correct | Add a method to the protocol |
| Forbidden | Read the harness's internal state |

**The second is forbidden outright.** A feature that can only be built through a back door
means the protocol is missing a capability. Add the protocol, not the back door.

## One client, both form factors

The web build and the desktop build share this code. The desktop build differs only in its
shell: a host providing a window and local file access.

**A feature built here reaches both.** That is the point of sharing: one interface, two
hosts.

## What this component does not decide

It does not decide which instance, model or identity a session uses — those are values the
composition carries, and the client passes them on.

It does not decide how the state reaches it. Rendering the stream, holding the connection
and pushing updates are the server's work; the client receives and displays.

## Composition

`client` is named in the composition alongside the server that serves it, so a deployment
reached only through a command line carries no interface at all.

## The obligation it carries

The layer this belongs to is necessary: a complete agent can be reached from a window or a
browser. `client` ships with the harness, and it has no "disabled" configuration — a
deployment that runs no interface names no client, rather than switching the component off.
