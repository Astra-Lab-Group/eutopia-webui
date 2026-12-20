// Reading the protocol's values off the wire. protocol.md §Transport: a scalar is its text,
// so everything an XML document carries arrives as a string — `seq` is "1", `delta` is
// "true". The interface reads those back into the types the contract names: seq is a
// number, delta is a boolean. One place, so the stream and the history page agree.

/** A number the wire wrote as text; a missing or non-numeric value is 0. */
export function numeric(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

/** A boolean the wire wrote as text: "true" is true, "false" is false, a real boolean passes. */
export function boolean(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value.toLowerCase() === "true";
  return false;
}

/** One protocol object as a plain record: kebab-case element names already folded to camelCase. */
export function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
