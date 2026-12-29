// The icon button: an action drawn as a glyph with a name, not a word.
//
// webui.md §The window: most interactions in a surface are glyphs — a send, a close, an
// attach — and the words they carry are their labels for assistive technology, not their
// rendering. A text button is for the few actions a reader must recognise by reading:
// Save, Sign in, a section's name.
//
// The name travels twice: as `title` (the tooltip) and as `aria-label`. A glyph without
// either is a button nobody can name — by pointer, by screen reader, or by memory.

import type { ComponentProps, ReactNode } from "react";

export interface IconButtonProps extends Omit<ComponentProps<"button">, "children"> {
  /** The action's name: the tooltip, and what assistive technology announces. */
  label: string;
  /** The glyph. */
  icon: ReactNode;
  /** Emphasised, like a primary text button — used once per surface at most. */
  primary?: boolean;
}

export function IconButton({ label, icon, primary, className, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={[primary ? "u-btn-icon u-btn-icon-primary" : "u-btn-icon", className]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {icon}
    </button>
  );
}
