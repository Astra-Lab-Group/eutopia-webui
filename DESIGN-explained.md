# Swiss International Typographic — explained

The reasoning behind the tokens in [`DESIGN.md`](DESIGN.md). **Every concrete value lives in
`DESIGN.md` and is only referenced here, never repeated** — the spec is the single source of
truth; this file explains *why* and *how to apply*.

The vocabulary is the Swiss International Typographic Style (Müller-Brockmann *Grid Systems*,
Ruder *Typographie*, Tschichold *The New Typography*) — a set of principles, not a brand.

## 1. Visual theme and atmosphere

Neutral, objective, structural. The interface reads like a well-set technical document:
hierarchy comes from **size, weight and space**, never from colour or ornament. Whitespace is
an active element. The absence of a signature colour is the signature — the system's identity
is its grid discipline and its typography, not a hue.

## 2. Colour roles

Colours are **functional, not decorative**; the palette is in [`DESIGN.md → colors`](DESIGN.md).

- **Ink (`text`)** carries every heading and body line; **accent defaults to the same ink**.
- **Neutrals** (`background` / `surface` / `border` / `text_muted`) do the structural work.
- **Focus** is the one chromatic exception — a keyboard-focus ring, for accessibility only.
- **State colours** (`success` / `warning` / `error`) are semantic only.

Dark mode swaps the paired neutrals for their `dark_` counterparts; the semantic set holds.
Apply it at the platform layer (`prefers-color-scheme` or the `data-theme` attribute).

## 3. How the tokens reach CSS

`@google/design.md` exports Tailwind and W3C DTCG JSON — **not CSS**. The mapping from
DESIGN.md to CSS custom properties is authored, in `src/styles/tokens.css`. A value changed in
`DESIGN.md` is changed there; the stylesheet is the one place the CSS form of it lives.

## 4. Deviations for an application surface

The vocabulary was translated for an intranet documentation site. This interface is an
application: dense lists, a stream, a composer, approval cards. The deviations, and why:

| Pressure | Resolution | Why |
|:--|:--|:--|
| Documentation body size at reading length | list rows use `small`; long-form text keeps `body` | a session list is a scannable index, not prose |
| No application components in the spec | `components:` gains the app's own set | the spec is the one place component values live |
| No overlay, focus-ring or shadow tokens (the linter's component whitelist has none) | overlays are a surface fill plus a hairline; focus is the `focus` colour as a 2px outline; no blur shadows | elevation by contrast, per the vocabulary |
| No web fonts (offline, no CDN) | the stacks fall back to the system faces | the interface must load without a network |
| No 12-column grid in a sidebar-plus-stream layout | the grid is expressed as the spacing scale; columns belong to the stream | the scale is the system, the columns are the page's |

## 5. The type scale in practice

One grotesque (Inter) at 400/500/600; **JetBrains Mono** for code and identifiers. Display
sizes are set tight; body text is normal tracking. Flush-left, ragged-right. Hierarchy from
size and space, not colour.

## 6. Layout

Spacing is a multiple of 8 (4 / 8 / 16 / 24 / 40 / 64 / 96). Content width is disciplined by
a max measure held around 72rem. Margin breaks are deliberate and named — never incidental
drift.

## 7. What is not in the spec

- **A widget library.** A button, a field, an overlay are the renderer's, not the contract's.
- **A slot contract.** Where a surface is extended is `eutopia-ui-server`'s `slots.md`.
- **Per-component states** beyond the ones named in `components:` — a pressed state is a
  separate entry, never a nested key.
