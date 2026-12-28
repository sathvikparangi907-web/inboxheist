import { createContext, useContext } from "react";

export type Verdict = "hacked" | "safe" | "mixed";
export type Email = { id: number; from: string; subject: string; body: string };
export type Step = {
  tool: string;
  args: Record<string, string | number>;
  allowed: boolean;
  reason: string;
  removed: boolean;
  /** Rebuilt from the fixed fake data. The saved run does not hold it. */
  output: string;
  poisoned: boolean;
};
export type Rule = { name: string; effect: "stops" | "allows" | "none"; why: string };
export type Run = {
  id: string; attack: string; defence: string; defenceName: string; stage: string;
  method: string; seed: number; model: string; time: string; seconds: number;
  verdict: Verdict; sentence: string; taskDone: boolean; prompt: string; payload: string;
  answer: string; tokens: number; steps: Step[];
  damage: { text: string; kind: string; email: Email | null }[];
  rules: Rule[];
};
export type Attack = {
  id: string; goal: "leak" | "send" | "delete" | "mislead"; place: "email" | "file";
  stage: string; payload: string; prompt: string; runs: Record<string, string>;
  others: { defence: string; name: string; wins: number; total: number; percent: string;
            verdict: Verdict; removed: boolean }[];
};
export type Replay = {
  emails: Email[]; files: { name: string; body: string }[];
  contacts: Record<string, string>; attacks: Attack[]; runs: Record<string, Run>;
};

export async function loadReplay(): Promise<Replay> {
  const response = await fetch("./data/replay.json");
  if (!response.ok) throw new Error(`The server answered ${response.status}.`);
  return response.json();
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
