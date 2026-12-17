---
version: alpha
name: Eutopia WebUI
description: "International Typographic Style for the Eutopia web interface — strict grid, one grotesque, neutral palette, hierarchy by size and space, colour functional only."
colors:
  primary: "#111111"
  background: "#ffffff"
  surface: "#f5f5f5"
  text: "#111111"
  text_muted: "#6b6b6b"
  border: "#e0e0e0"
  accent: "#111111"
  focus: "#0b57d0"
  # Dark scope: neutral roles invert; semantic roles (primary/accent/state/focus) hold.
  dark_background: "#111111"
  dark_surface: "#1c1c1c"
  dark_text: "#f0f0f0"
  dark_text_muted: "#a0a0a0"
  dark_border: "#2e2e2e"
  code_background: "#f5f5f5"
  dark_code_background: "#1c1c1c"
  success: "#1a7f37"
  warning: "#9a6700"
  error: "#cf222e"
  dark_success: "#3fb950"
  dark_warning: "#d29922"
  dark_error: "#f85149"
typography:
  body:
    fontFamily: Inter
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.6
  h1:
    fontFamily: Inter
    fontSize: 2.5rem
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  h2:
    fontFamily: Inter
    fontSize: 1.75rem
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  h3:
    fontFamily: Inter
    fontSize: 1.25rem
    fontWeight: 500
    lineHeight: 1.3
  small:
    fontFamily: Inter
    fontSize: 0.8125rem
    fontWeight: 400
    lineHeight: 1.4
  mono:
    fontFamily: "JetBrains Mono"
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sm: 0px
  md: 0px
  lg: 0px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 40px
  "2xl": 64px
  "3xl": 96px
components:
  nav-item:
    textColor: "{colors.text_muted}"
    typography: "{typography.body}"
    padding: "8px 16px"
  nav-item-active:
    textColor: "{colors.text}"
    typography: "{typography.body}"
    padding: "8px 16px"
  code-block:
    backgroundColor: "{colors.code_background}"
    textColor: "{colors.text}"
    typography: "{typography.mono}"
    padding: "16px 24px"
  admonition:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    padding: "16px 24px"
  table:
    textColor: "{colors.text}"
    typography: "{typography.body}"
  link:
    textColor: "{colors.text}"
  button-primary:
    backgroundColor: "{colors.text}"
    textColor: "{colors.background}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "{colors.text_muted}"
    textColor: "{colors.background}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
  button-secondary:
    backgroundColor: "{colors.background}"
    textColor: "{colors.text}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
  button-danger:
    backgroundColor: "{colors.error}"
    textColor: "{colors.background}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
  session-row:
    backgroundColor: "{colors.background}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    padding: "8px 16px"
  session-row-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    padding: "8px 16px"
  message-user:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    padding: "8px 16px"
  message-assistant:
    backgroundColor: "{colors.background}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    padding: "8px 0px"
  composer-input:
    backgroundColor: "{colors.background}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    padding: "8px 16px"
  approval-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    padding: "16px 24px"
  approval-card-accept:
    backgroundColor: "{colors.success}"
    textColor: "{colors.background}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
  approval-card-refuse:
    backgroundColor: "{colors.background}"
    textColor: "{colors.error}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
  tool-call:
    backgroundColor: "{colors.code_background}"
    textColor: "{colors.text}"
    typography: "{typography.mono}"
    padding: "8px 16px"
  status-success:
    textColor: "{colors.success}"
    typography: "{typography.small}"
  status-warning:
    textColor: "{colors.warning}"
    typography: "{typography.small}"
  status-error:
    textColor: "{colors.error}"
    typography: "{typography.small}"
---

## Overview

Swiss International Typographic Style applied to an intranet documentation
site (MkDocs Material). Principles: **strict grid, one grotesque family,
neutral palette, hierarchy from size and space, no ornament.** Colour is
functional only — state and emphasis, never decoration.

This is a **principled reference**, not a brand. The system's identity comes
from its structure (grid, type scale, restraint), not a signature colour.

## Colors

Neutral-first. Black, white, greys carry all structure.

- **Background (`#ffffff` / dark `#111111`):** Page canvas. Light default,
  dark mode inverts.
- **Text (`#111111` / dark `#f0f0f0`):** Near-black body ink. All headings,
  body text, primary UI text.
- **Text muted (`#6b6b6b` / dark `#a0a0a0`):** Secondary text — navigation
  items, metadata, captions. Never for body copy.
- **Surface (`#f5f5f5` / dark `#1c1c1c`):** Subtle grey block — code blocks,
  admonitions, table zebra. Structural grouping, not decoration.
- **Border (`#e0e0e0` / dark `#2e2e2e`):** Hairline rules. Table lines,
  dividers, code block edges. Only where meaning demands separation.
- **Accent (`#111111`):** Default accent **equals ink**. No brand colour.
- **Focus (`#0b57d0`):** The single functional colour — keyboard focus ring,
  current-page indicator. Used nowhere else.
- **State colours** (`success`/`warning`/`error`): admonition states only.
  Functional, not decorative.

No gradients. No brand-blue. Every hue has a job.

**Colour modes (light / dark).** This spec models both modes in one `colors:`
table via a parallel `dark_` scope: neutral roles are **paired**
(`background`↔`dark_background`, `surface`↔`dark_surface`, `text`↔`dark_text`,
`text_muted`↔`dark_text_muted`, `border`↔`dark_border`, `code_background`↔
`dark_code_background`), while **semantic roles hold across modes** (`primary`,
`accent`, `focus`, `success`, `warning`, `error` are the same value in light
and dark). Selecting a mode means swapping the paired neutrals for their
`dark_` counterpart; the semantic set does not change. Apply the mode at the
platform layer (`prefers-color-scheme`, or MkDocs Material's `theme` toggle).

## Typography

**One grotesque (Inter)** in three weights: 400 (body), 500 (h3/emphasis),
600 (h1/h2). Hierarchy from **size and spacing**, not colour or ornament.

- **Display sizes tight** (`-0.02em` at h1, `-0.01em` at h2) — machined
  headlines; normal tracking at body.
- **JetBrains Mono** for code — a second family is earned by the content type.
- **Flush-left, ragged-right** everywhere. Never justified.

## Layout

The grid is the system.

- **12-column grid**, 24px gutter, 8px baseline. Content aligns to columns.
- **Spacing scale is multiples of 8** (4 / 8 / 16 / 24 / 40 / 64 / 96).
- **Max content width** ~72rem for line-length discipline.
- **Margin breaks are deliberate and named** — never incidental drift.

## Elevation & Depth

**No shadows.** Elevation is expressed by background contrast (surface vs
background) and hairline borders. A blur-based shadow is a deviation requiring
justification.

## Shapes

**No rounded corners.** `radius: 0` across all components. Deviation must be
justified by function (a pill switch, a circular avatar), never by
"aesthetic friendliness".

## Components

- **`nav-item` / `nav-item-active`:** Text in muted ink; active state steps up
  to full ink. No coloured pill, no background fill — hierarchy by weight and
  contrast.
- **`code-block`:** Surface background, hairline border, mono type. Flat.
- **`admonition`:** Surface background. State colour is a **left rule or icon**,
  not a full-colour fill (keeps the neutral field intact).
- **`table`:** Hairline borders only. No zebra unless surface alternation aids
  scanning.
- **`link`:** Ink-coloured, underlined on hover. The focus ring (`focus`) is
  the only chromatic interaction cue.
- **`button-primary`:** Ink background, canvas text. The high-emphasis action
  is black — not a brand colour.

> **Reasoning & application guidance** — the *why* behind these tokens,
> component behaviour, responsive/accessibility rules and the agent prompt
> guide live in [DESIGN-explained.md](DESIGN-explained.md). This file stays
> the single source of truth for every value.

## Do's and Don'ts

- **Do** hold the grid; every element sits on a column or the 8px baseline.
- **Don't** introduce a brand colour "to make it pop" — importance comes from
  type scale and space.
- **Do** use size and weight to establish hierarchy before reaching for colour.
- **Don't** add border-radius for friendliness; corners are sharp.
- **Don't** add drop shadows; use surface contrast or a hairline rule.
- **Do** keep one accent (`focus`) for interaction states; everything else
  stays neutral.
- **Don't** centre body text — flush-left, ragged-right.
