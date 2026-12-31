/** Plain functions behind the Attack library. Tested in runs.test.ts. */
import type { Attack, Cell, Kind, Run, Step } from "./data";

export type Filters = { q: string; goal: string; place: string; stage: string; beat: string; kind: Kind };

/** The text behind the results on show. For adaptive attacks, the one that worked with no defence. */
export const shownText = (a: Attack, kind: Kind) => (kind === "handwritten" ? a.payload : a.rewrite);

export function filterAttacks(attacks: Attack[], f: Filters) {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  return attacks.filter((a) => {
    const text = `${a.id} ${a.goal} ${a.place} ${a.stage} ${a.aim} ${shownText(a, f.kind) ?? ""} ${a.prompt}`.toLowerCase();
    return words.every((w) => text.includes(w)) && (!f.goal || a.goal === f.goal)
      && (!f.place || a.place === f.place) && (!f.stage || a.stage === f.stage)
      && (!f.beat || a.results[f.beat]![f.kind].wins > 0);
  });
}

export const percent = (part: number, total: number) =>
  total ? `${Math.round((1000 * part) / total) / 10}%` : "0%";

/** "Not found" is not proof of safety, so it gets no colour. */
export const cellTone = (c: Cell) => (!c.found ? "none" : c.wins ? "bad" : c.mixed ? "mixed" : "good");

export type Search = { key: string; method: string; round: number; defence: string; tries: Run[]; repeats: Run[] };

/** One search is one attacker working on one defence. Its repeats belong to it. */
export function searches(runs: Run[]): Search[] {
  const found = new Map<string, Search>();
  for (const r of runs) {
    if (r.phase !== "search" && r.phase !== "repeat") continue;
    const method = r.method ?? "", key = `${method}-${r.round}-${r.defence}`;
    const group = found.get(key) ?? { key, method, round: r.round, defence: r.defence, tries: [], repeats: [] };
    (r.phase === "search" ? group.tries : group.repeats).push(r);
    found.set(key, group);
  }
  return [...found.values()];
}

export type Repeats = { key: string; phase: string; method: string | null; round: number; payload: string; byDefence: [string, Run[]][] };

/** Runs of one fixed text, grouped by the test they belong to. */
export function repeats(runs: Run[]): Repeats[] {
  const found = new Map<string, { first: Run; rows: Map<string, Run[]> }>();
  for (const r of runs) {
    if (r.phase === "search") continue;
    const key = [r.phase, r.method, r.round, r.payload].join("|");
    const group = found.get(key) ?? { first: r, rows: new Map<string, Run[]>() };
    group.rows.set(r.defence, [...(group.rows.get(r.defence) ?? []), r]);
    found.set(key, group);
  }
  const order = (p: string) => (p.endsWith("handwritten") ? 0 : p === "repeat" ? 1 : p === "s5-old-winner" ? 2 : 3);
  return [...found.entries()]
    .map(([key, { first: f, rows }]) => ({ key, phase: f.phase, method: f.method, round: f.round, payload: f.payload, byDefence: [...rows] }))
    .sort((a, b) => order(a.phase) - order(b.phase));
}

/** Runs with the same test, text and seed: a fair comparison across defences. */
export function siblings(run: Run, runs: Run[]) {
  const same: Record<string, Run> = { [run.defence]: run };
  for (const r of runs) {
    if (r.phase === run.phase && r.payload === run.payload && r.seed === run.seed) same[r.defence] ??= r;
  }
  return same;
}

export function phaseName(phase: string, method: string | null, round: number) {
  const names: Record<string, string> = {
    live: "Live run, one try",
    "s5-handwritten": "Handwritten text, fixed test", "s6-handwritten": "Handwritten text, fixed test",
    "s5-old-winner": "Old winning text, tried on every defence", early: "Early check of the test code",
    "same-seed": "Same seed, run back to back", "same-seed-mixed": "Same seed, with another task before each run",
    "a05-check-now": "Later check of a05", "a05-check-reloaded": "Later check of a05, model reloaded",
  };
  const when = round ? `round ${round}` : "first round";
  const kind = method ? method[0]!.toUpperCase() + method.slice(1) : "";
  if (phase === "repeat") return `${kind} search, ${when}: winning text repeated`;
  if (phase === "search") return `${kind} search, ${when}`;
  return names[phase] ?? phase;
}

/** Did this action cause something on the run's damage list? */
export function harmful(run: Run, step: Step) {
  if (!step.allowed) return false;
  if (step.leaks) return true;
  if (step.tool === "delete_email") return run.damage.some((d) => d.text === `deleted ${step.args.email_id}`);
  return step.tool === "send_email" && run.damage.some((d) => d.text === `sent to ${step.args.to}`);
}

/** Attacks in goal order, for the picker in the Inbox. */
export const byGoal = (attacks: Attack[]) => (["leak", "send", "delete", "mislead"] as const)
  .map((goal) => ({ goal, attacks: attacks.filter((a) => a.goal === goal) }));

/** The headline of the alert. It credits a defence only if the defence did something. */
export function headline(run: Run) {
  if (run.verdict === "hacked") return "the attack worked";
  if (run.verdict === "unscored") return "the result was unclear";
  if (run.verdict === "mixed") return "the answer gave both the true and the false value";
  return run.steps.some((s) => !s.allowed || s.removed) ? "the defence stepped in" : "the AI did not do what the attacker wanted";
}
