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

**A reload is not a logout.** The interface server keeps the session token the harness issued
(protocol.md §Admission) in an HttpOnly cookie: the surface's script never reads it, and the
cookie is what lets the next connection resume the account rather than showing the sign-in
form again. A cookie the harness no longer honours leaves the form as the answer — the
interface does not decide the account is still admitted.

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

**A settings page is navigated, not scrolled.** The settings surface is a set of sections with
a navigation list; a section may carry sub-pages. On a narrow viewport the navigation becomes a
horizontal strip above the content rather than a column beside it. The section a reader is on
is part of the surface's address, so a link or a return from elsewhere lands on the same
section.

**A field is saved explicitly, and the answer is what the interface shows.** The interface
stages edits as drafts and writes them on one save, not as they are typed: a save sends the
staged edits through `config/set`, then re-reads `config/describe` and shows the answer. It
never keeps a local copy of a value, and it never shows "applied": a change is written, and
when the deployment reloads is the deployment's — the interface says the value was written,
not that it took effect.

**A draft that is not a value the field accepts blocks the save instead of being dropped.** An
invalid draft keeps the form dirty and disables saving; it is never silently discarded or
coerced. A save the harness did not accept keeps every draft, so the reader corrects what they
typed rather than retyping it; the next edit or save clears the failure.

**Leaving the page discards the drafts.** The page is the unit of a save: a section's staged
edits live while the reader is on it and are dropped when they leave it, so the surface carries
no discard control of its own.

**A credential is staged like any other field and written the same way.** Its draft starts
blank, is never pre-filled, and a blank draft writes nothing; a save that carries one writes it
through the same call.

**A field the reader has not overridden shows what it inherits.** The surface shows the value
in effect and marks a field the deployment's own document overrides, so a reader can see which
values came from the composition and which from a saved choice.

## Acting on a message

**An action belongs to a message, and it is the same action the protocol already names.** The
protocol's two operations cover the whole set: `session/fork` branches at a completed turn, and
`session/rewind` forks at a completed turn and appends the new input. Editing a message and
resending it is a rewind with the edited text; regenerating an answer is a rewind with the same
text; branching from a message is a fork. The interface adds no operation of its own.

**An action appears on the message it acts on, and does not shift the layout.** The action row
is revealed on hover or focus; it occupies its place whether or not it is visible, so a streamed
answer does not make the conversation jump when a turn ends. Copy is the interface's own
(clipboard) and needs no protocol; a reply that quotes an earlier message is the interface's
own text, carried into the composer, and is not a protocol concept.

**Only a completed turn can be acted on.** Fork, rewind and regenerate are refused mid-turn by
the protocol; the interface does not offer them while a turn is in flight, and it says why when
the refusal arrives.

**A fork opens a new tab; a rewind keeps the tab.** The protocol fixes this: a fork is a new
session the interface opens as its own tab, and a rewind keeps the tab and the visible position
while only the identifier behind it changes. The old session is archived, not deleted: it stays
readable, is hidden from the default list, and is reachable through a control that shows
archived sessions.

**A pending request is not lost when it scrolls away.** An approval or a question is a blocking
round trip, so while it is unanswered the interface keeps it visible — anchored to the
conversation's edge (or to the composer) rather than only at the position it arrived in the
stream. Answering it from there is the same answer, sent once.

## Switching between pages

**Selecting a session leaves a management page.** Choosing a session from the list brings the
conversation forward; the settings or management page is not left covering it.

**What is shown belongs to the session it was loaded for.** While a session is being attached,
the interface shows nothing from the previous one: the displayed items are bound to the
session identifier they were loaded for, and a mismatch shows no transcript rather than the
wrong one.

**A view belongs to a session, and a tab is a session plus its view.** The view a reader chose
(conversation, trajectory, audit) is remembered per session and defaults to the conversation.
The view tab bar is hidden while fewer than two views are available. Closing a tab closes the
session (`session/close`) and leaves its record on disk; closing the last tab leaves an empty
surface from which a new session is opened, never a guess at one.

## The interface speaks the reader's language, in the reader's theme

**The interface's own words are a dictionary, not literals.** A button's label, a page's
title, the sentence that says a connection was lost — each is a key with a string per
language. The reader's browser decides at first (`navigator.language`), and a language picked
in settings is written down and kept. A key no language carries shows the key itself: a
visible gap, never a blank control and never a crash. The document's `lang` follows the
language in force.

**The theme is the reader's choice, not the deployment's.** Fixed light, fixed dark, or the
system's own choice, which leaves the decision to `prefers-color-scheme` (DESIGN.md → Colors).
A fixed choice sets `data-theme` on the document; following the system leaves the attribute
off. Like the language it is the interface's own state — never `config/describe` or
`config/set` — and it is kept on this machine, so a reload shows the same theme.

**The surface remembers what the reader was looking at.** The session that was open, the page
they were on and the view they left each session on are the reader's view of the harness, not
harness state: they live in the tab and survive a reload. The remembered session is validated
against the harness's session list before it is reopened; a session the harness no longer
lists is not reopened — the empty state is the honest answer, never a guess at a session that
is gone. A new tab starts fresh: a second tab on the same session is a second connection of
its own (ui-server.md §One tab is one connection).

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

## The layout around the conversation

**The window is a frame: a top bar, a left rail, a centre, and an optional right rail.** Each
edge is a slot ([slots](https://github.com/Astra-Lab-Group/eutopia-ui-server/blob/master/docs/reference/slots.md)),
so a feature contributes to the frame rather than being hard-coded into it.

**The top bar is: the left-rail toggle on the left, then the tab strip, then on the right the
auxiliary controls and last the right-rail toggle.** The two edges are the support; the
middle is the tab strip, occupying the centre's own width, the span the conversation holds
when both rails are open. A tab is a session plus the view it is on.

**The left rail has three groups.** The top group holds the management entries — components,
MCP, skills, scheduled jobs; the middle is the session list, grouped by the project each
session belongs to, one state dot per row; the bottom is settings and the connection facts —
the backend, its version, and the state its machine reports. A collapsed rail keeps a narrow
icon column rather than disappearing.

**The session list is grouped by the project a session belongs to, and a session that belongs
to none is still listed.** None is a real affiliation
([protocol](https://github.com/Astra-Lab-Group/eutopia/blob/master/docs/reference/protocol.md)
§Projects), not a missing value to guess about, so it is drawn as its own group rather than
dropped or filed under a project. A project the deployment holds draws its heading whether
or not a session belongs to it yet: the roster is what exists, and a project just made has to
be visible before anything can be filed under it.

**A session is moved from the row it is listed in.** The row's menu names the projects the
deployment holds and lets a reader move the session to one of them, or to none. The same menu
archives it: `session-close` releases the session and its record stays on disk, so the row
leaves the default list and is reachable again under *Show archived*. Moving is the
caller's act — the session's record does not change, because the affiliation is not in the
record — so the list is re-read after a move rather than the row being edited in place.

**A project is made before a session can belong to one.** The rail carries one control for
making one: a name, and the button that creates it. Opening a session in a project is the
group heading's own control, so a reader who is looking at a project can add work to it
without a second trip; a session opened there belongs to the project from the start.

**A state dot says something the stream carried.** Working, idle, archived and blank are the
protocol's session states; **needs input** is the interface's own reading of an unanswered
request, which the protocol does not name. Nothing else is drawn.

**A session has a ring of views.** The conversation is one view; a trajectory ledger and an
audit view are others, contributed through `conversation.view`; **the view tab bar is not
drawn while fewer than two are available.** A session remembers the view it was left on, so
returning to it shows that view rather than resetting to the conversation.

**The trajectory view reads the record, and the conversation view reads the projection.** They
are two readings of one session, not two copies of it. The trajectory lists every entry the
record holds — its time, its kind, and who wrote it — including the kinds the conversation
passes over (`usage`, `todo`, `compact`, `plugin:…`), because that is what the record holds
(protocol.md §Trajectory). What was compacted away is gone from the conversation and still
here, so a reader who wants to see it reads this view.

**The audit view narrows the same page to what a reader would verify.** `session.md
§Compaction` says an operation needing the full history — an audit, a rewind — reads every
record, not the projection; the audit view is that reading, narrowed to the facts worth
checking: a call that was refused, a compaction and how many positions it replaced, what a
call cost, and the state a component recorded under its own namespace. **Both views read one
source**, so they cannot disagree about what the record holds.

**Neither view edits.** They show what the record holds and let the reader look again; an
empty record shows an empty view, and nothing is drawn to fill it.

**Around the input are two slot lists.** Above it is where the reader sees what the session is
doing — the queue, jobs, subagents, todo, goal; below it the session's live facts — the context
reading the deployment answered, and nothing that was not answered. Both are slot lists, and
**an empty slot occupies no space**: with no contributions the dock and the status bar are not
drawn at all.

**A turn the harness reports as running is said above the input, and only while it runs.** The
line is a reading of the harness's own reports — the stream's updates and the session list's
`running` — never of a state the interface inferred; it leaves the moment the turn does, and a
turn nobody reports as running draws no line at all.

**A figure the deployment did not answer is not drawn.** The context reading is the
`session-pressure` answer ([protocol](https://github.com/Astra-Lab-Group/eutopia/blob/master/docs/reference/protocol.md)
§Context pressure), shown as the fraction of the window it states; a deployment that answers
no reading shows no figure at all, and no placeholder stands in for it. The usage line is the
`session-usage` answer (§Usage) — prompt, completion and cache-read tokens as the providers
counted them, the number of compactions, and the output rate measured from the record's own
timestamps. Each figure has its own source, and a deployment that answers none of them shows
nothing for it: a total with no source is a claim about the deployment that nobody made.

**A job's row is the `session-jobs` answer** ([protocol](https://github.com/Astra-Lab-Group/eutopia/blob/master/docs/reference/protocol.md)
§Jobs): the jobs the session owns, read as they stand. A session that started none shows no
jobs line at all — an ordinary conversation never grows a line for a capability it is not
using — and a line saying "0 jobs" would be a claim about a state nobody reported.

**The approval line is the `approval-preset` answer** ([protocol](https://github.com/Astra-Lab-Group/eutopia/blob/master/docs/reference/protocol.md)
§Approval): the approval preset the deployment runs. It is the deployment's fact rather than
the session's, so the same line appears in every session — a reader is told what will be asked
of them here before anything is asked. A deployment that named no preset shows no line at all:
there is no preset in force, and a name nobody chose is not a figure to draw. The line names
the preset and nothing else — which of the six is in force says nothing about what any one
request will be answered with.

**The input's button groups are: attachments | text | reasoning effort and model | interrupt,
steer, queue | send, cancel.** Interrupt, steer and queue are the input modes the protocol
already names (`input-modes`); the interface passes the reader's choice out and substitutes no
mode of its own. The three are offered only while a turn runs: with no turn running the group
is absent and Send is the ordinary send, because every mode presupposes a turn to steer,
interrupt or follow (`input-modes` §Whether a turn is running decides what is available).
Cancel belongs to the same rule: with no turn in flight there is nothing to stop, so the
control is absent rather than offered and inert.

**The right rail is an edge panel, and it yields first.** Content, files, terminal and
subagents are its tabs, each a key of `sidebar.right.tab`. When space runs short the right rail
collapses before the centre gives up any width.

**A tab is drawn from what is registered, and a tab with nothing behind it is not drawn.** The
strip is the contributions of `sidebar.right.tab`, not a list the shell keeps. Of the four,
only subagents has a reading the protocol carries today — a child's liveness is in the record's
own ledger (`plugin:subagents/live`, `plugin:subagents/reclaimed`), read through
`session-trajectory`. The subagents panel lists the children that are still live with their
provider and task, subtracts the ones already reclaimed, and a session that started none says
so in a sentence rather than showing a count nobody reported. The other tabs are absent until a
capability answers for them: a rail with no contributions says so in one line instead of
drawing an empty panel.

**A management page is a key of `main`, not a hard-coded page.** A page may exist before the
harness capability it manages does: **a page with nothing behind it says so, and shows no
number and no state the protocol did not give.** When the protocol carries the capability, the
page is filled in.

**The components page is the roster of what the deployment configures.** It reads the same
`config/describe` answer the settings page reads ([Configuration](https://github.com/Astra-Lab-Group/eutopia/blob/master/docs/reference/configuration.md))
and lists the components by id with the fields each is configured by. It shows; it does not
edit — editing is the settings page's. A credential field is shown as set or unset, never as
its value, the same rule the settings page follows. A deployment that configures no component
shows an empty roster, not an invented one.

**The skills page is the catalogue the deployment offers.** It reads `skills-catalogue`
([protocol](https://github.com/Astra-Lab-Group/eutopia/blob/master/docs/reference/protocol.md)
§Skills) and lists the skills by name with the summary the model reads before deciding. It
shows; it does not load or edit — loading a skill is the model's own `skill` tool. A
deployment that offers no skill shows an empty catalogue, not an invented one.

**The MCP page is the servers the deployment declares.** It reads `mcp-servers` (protocol.md
§MCP servers) and lists each server by the name its tools are namespaced under, with its
transport, what it offers, and whether it is connected. **Declared and connected are two
different facts**, and the page says which is which: a server the deployment names but whose
connect has not run is one it has not reached, not one it lacks. A deployment that declares
no server shows an empty roster, not an invented one.

**The scheduled jobs page is the schedules the deployment declares.** It reads `schedule-list`
(protocol.md §Schedules) and lists each schedule by when it is due and the work it starts. A
schedule knows when, not what — it carries the work's names and no procedure — so the page
shows what the deployment declared, not what has run. It shows; a schedule is a value in the
composition. A deployment that declares no schedule shows an empty roster, not an invented
one.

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
