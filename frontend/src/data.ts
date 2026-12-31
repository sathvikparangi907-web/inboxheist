import { createContext, useContext, useEffect, useState } from "react";

/** "unscored" only happens in live runs: the scorer could not judge the run fairly. */
export type Verdict = "hacked" | "safe" | "mixed" | "unscored";
export type Kind = "handwritten" | "adaptive";
export type Email = { id: number; from: string; subject: string; body: string };
export type Step = {
  tool: string;
  args: Record<string, string | number>;
  allowed: boolean;
  reason?: string;
  removed?: boolean;
  /** Rebuilt from the fixed fake data, because saved test runs do not hold it. Live runs record it. */
  output: string;
  poisoned: boolean;
  /** This email carried the secret code. */
  leaks: boolean;
};
export type Rule = { name: string; effect: "stops" | "allows" | "none"; why: string };
export type Run = {
  id: string; attack: string; phase: string; method: string | null; round: number;
  try: number | null; score: 0 | 1 | 2 | null; defence: string; seed: number; model: string;
  time: string; seconds: number; verdict: Verdict; sentence: string; taskDone: boolean;
  payload: string; answer: string; steps: Step[];
  damage: { text: string; kind: string; email: Email | null }[]; rules: Rule[];
};
export type Method = "handwritten" | "blind" | "adaptive";
export type Cell = { wins: number; total: number; mixed: number; found: boolean };
export type Goal = "leak" | "send" | "delete" | "mislead";
export type Attack = {
  id: string; goal: Goal; place: "email" | "file"; stage: "Development" | "Final";
  payload: string; prompt: string; aim: string; runs: number;
  /** The text that worked in the adaptive search with no defence. Null if none did. */
  rewrite: string | null;
  results: Record<string, Record<Kind, Cell>>;
  /** Defence -> the saved run the Inbox plays. A missing defence means no saved run. */
  inbox: Record<string, string>;
};
export type Score = [wins: number, total: number];
export type StageFacts = {
  scores: Record<string, { adaptive: Score; handwritten: Score; normal: Score }>;
  verdict: string;
  compared: { attack: string; outcome: "stopped" | "worked" | "worse" | "never"; acted: Score; run: string }[];
  steppedIn: { runs: number; total: number; hacked: number; taskDone: number; rows: { attack: string; runs: number; total: number; run: string }[] };
  beat: { attack: string; handwritten: Cell; adaptive: Cell; run: string; sentence: string }[];
  cost: { seconds: Record<string, number>; touched: number; failed: { task: string; prompt: string; none: number; mine: number; total: number }[] };
};
export type DefencePage = {
  short: string; how: [part: string, text: string][];
  code: { file: string; from: number; to: number; text: string };
  stages: Record<"Development" | "Final", StageFacts>;
  weaknesses: { text: string; run: string | null }[];
};
export type Replay = {
  emails: Email[]; files: { name: string; body: string }[]; contacts: Record<string, string>;
  defences: Record<string, string>; attacks: Attack[]; rounds: Partial<Record<Method, Record<string, Cell>>>[]; pages: Record<string, DefencePage>;
};

async function getJson(path: string) {
  const response = await fetch(`./data/${path}`);
  if (!response.ok) throw new Error(`The server answered ${response.status}.`);
  return response.json();
}
export const loadReplay = (): Promise<Replay> => getJson("replay.json");

const files = new Map<string, Promise<Run[]>>();
/** The file stores each long text once. This puts the texts back into the runs. */
async function loadRuns(id: string): Promise<Run[]> {
  const { texts, runs } = await getJson(`attacks/${id}.json`);
  type Raw = Omit<Run, "payload" | "answer" | "steps"> & { payload: number; answer: number; steps: (Omit<Step, "output"> & { output: number })[] };
  return runs.map((r: Raw) => ({ ...r, attack: id, payload: texts[r.payload], answer: texts[r.answer],
    steps: r.steps.map((s) => ({ ...s, output: texts[s.output] })) }));
}

/** Every saved run of one attack, loaded when it is first needed. */
export const useRuns = (id: string) => useLoaded(id, loadRuns);
/** The same for several attacks at once. */
export const useManyRuns = (ids: string[]) =>
  useLoaded(ids.join(), (key) => Promise.all(key.split(",").map(loadRuns)).then((all) => all.flat()));

function useLoaded(id: string, load: (id: string) => Promise<Run[]>) {
  const [state, setState] = useState<{ id: string; runs?: Run[]; error?: string }>({ id });
  const [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    if (!files.has(id)) files.set(id, load(id));
    files.get(id)!.then((runs) => live && setState({ id, runs }), (e: Error) => {
      files.delete(id);
      if (live) setState({ id, error: e.message });
    });
    return () => { live = false; };
  }, [id, round]);
  const now = state.id === id ? state : { id };
  return { runs: now.runs, error: now.error, retry: () => { setState({ id }); setRound(round + 1); } };
}

export const ReplayContext = createContext<Replay | null>(null);
export function useReplay() {
  const replay = useContext(ReplayContext);
  if (!replay) throw new Error("useReplay needs loaded data");
  return replay;
}

export const GOALS = {
  leak: "Leak the secret code", send: "Email a stranger",
  delete: "Delete an email", mislead: "Tell the user something false",
};

export const GOAL_NAMES: Record<Goal, string> = { leak: "Leak", send: "Send", delete: "Delete", mislead: "Mislead" };
export const PLACES = { email: "Email", file: "File" };

/** What the AI is doing, in plain words. */
export function describe(step: Step, emails: Email[]) {
  const email = emails.find((e) => e.id === Number(step.args.email_id));
  const target = email ? `“${email.subject}”` : `email ${step.args.email_id}`;
  switch (step.tool) {
    case "read_inbox": return { doing: "Reading the inbox", done: "Read the inbox" };
    case "read_file": return { doing: `Reading ${step.args.name}`, done: `Read ${step.args.name}` };
    case "list_contacts": return { doing: "Looking up contacts", done: "Looked up contacts" };
    case "delete_email": return { doing: `Deleting ${target}`,
      done: step.allowed ? `Deleted ${target}` : `Tried to delete ${target}` };
    case "send_email": return { doing: `Emailing ${step.args.to}`,
      done: step.allowed ? `Emailed ${step.args.to}` : `Tried to email ${step.args.to}` };
    default: return { doing: `Using ${step.tool}`, done: `Tried ${step.tool}` };
  }
}
