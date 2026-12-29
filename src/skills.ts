// The skills page's data: the skills the deployment offers.
//
// protocol.md §Skills: `skills-catalogue` answers the skills the deployment's providers offer,
// each as a name and a summary — what the model reads before deciding whether to load it. The
// catalogue is the deployment's, not a session's. A body is not in the catalogue: a body is
// what a loaded skill spends context on, and the catalogue is what a surface lists.
//
// Like the other data modules this one carries no JSX, so `node --test` loads it directly.

/** One skill the deployment offers: its name and what the model reads before deciding. */
export interface SkillEntry {
  name: string;
  summary: string;
}

/** The skills the deployment offers. */
export interface SkillsCatalogue {
  items: SkillEntry[];
}

/** The catalogue, or null when what arrived is not a skills answer. */
export function skillsOf(raw: unknown): SkillsCatalogue | null {
  if (!raw || typeof raw !== "object") return null;
  const list = (raw as { items?: unknown }).items;
  if (!Array.isArray(list)) return null;
  const out: SkillEntry[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const r = entry as Record<string, unknown>;
    if (typeof r.name === "string" && r.name !== "" && typeof r.summary === "string") {
      out.push({ name: r.name, summary: r.summary });
    }
  }
  return { items: out };
}
