// The scheduled jobs page's data: the schedules the deployment declares.
//
// protocol.md §Schedules: `schedule-list` answers the schedules the deployment declares, each
// with when it is due and the names of the work it starts. A schedule knows when, not what:
// it carries the work's names and no procedure, so the roster shows what a deployment
// declared, not what has run.
//
// Like the other data modules this one carries no JSX, so `node --test` loads it directly.

/** One schedule the deployment declares. */
export interface ScheduleEntry {
  kind: string;
  when: string;
  work: string[];
}

/** The schedules the deployment declares. */
export interface ScheduleList {
  items: ScheduleEntry[];
}

function workNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((w): w is string => typeof w === "string" && w !== "");
}

function scheduleOf(raw: unknown): ScheduleEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.kind !== "string" || r.kind === "") return null;
  // `when` is a time, an interval or an event name: the wire writes a scalar as its text
  if (typeof r.when !== "string" && typeof r.when !== "number") return null;
  return {
    kind: r.kind,
    when: String(r.when),
    work: workNames(r.work),
  };
}

/** The roster, or null when what arrived is not a schedule-list answer. */
export function schedulesOf(raw: unknown): ScheduleList | null {
  if (!raw || typeof raw !== "object") return null;
  const list = (raw as { items?: unknown }).items;
  if (!Array.isArray(list)) return null;
  const out: ScheduleEntry[] = [];
  for (const entry of list) {
    const schedule = scheduleOf(entry);
    if (schedule) out.push(schedule);
  }
  return { items: out };
}

/** When a schedule is due, in words a reader can act on. */
export function whenText(schedule: ScheduleEntry): string {
  switch (schedule.kind) {
    case "at":
      return `at ${schedule.when}`;
    case "after":
      return `after ${schedule.when}`;
    case "when":
      return `when ${schedule.when}`;
    default:
      // an unknown kind is shown as the deployment stated it rather than guessed at
      return `${schedule.kind} ${schedule.when}`;
  }
}
