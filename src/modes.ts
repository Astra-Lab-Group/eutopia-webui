// The input modes, as data (input-modes.md §Whether a turn is running decides what is
// available). A mode is offered only while a turn runs: `steer`, `interrupt` and `queue` all
// presuppose a turn to steer, interrupt or follow, so with no turn running the surface offers
// a plain send instead. A surface that offers a mode the state does not support is offering a
// message the loop will refuse — which is why availability is derived from the session's own
// state here rather than being a fixed list the shell keeps.
//
// This module carries no JSX so it can be asserted directly (`node --test` loads `.ts` and
// not `.tsx`).

/** The three modes the protocol names, as the wire spells them (protocol.md §Session). */
export type InputMode = "interrupt" | "steer" | "queue";

/** The modes, in the order input-modes.md lists them. */
const MODES: readonly InputMode[] = ["interrupt", "steer", "queue"];

/**
 * The modes this state may offer. Empty while no turn runs — the surface then offers a plain
 * send, which is what a prompt is when the session is idle.
 */
export function availableModes(turnRunning: boolean): InputMode[] {
  return turnRunning ? [...MODES] : [];
}

/**
 * What `session-prompt` carries: the chosen mode while a turn runs, and nothing when none
 * does. A prompt with no mode is `queue` by default (input-modes.md §What a mode answers),
 * so an absent mode is the ordinary send rather than a claim about a turn nobody reported.
 */
export function modeFor(turnRunning: boolean, chosen: InputMode): string | undefined {
  return turnRunning ? chosen : undefined;
}
