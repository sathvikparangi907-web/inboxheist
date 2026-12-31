/** Talks to the Live lab server on this computer. The agent itself runs there, in Python. */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Attack, Goal, Run, Step } from "./data";

export type Form = {
  task: string; place: "email" | "file"; payload: string; defence: string; goal: Goal;
  /** What each goal needs to be judged: an address, an email number, or a false answer. */
  to: string; email: number; false: string;
};
export type Status = {
  problem: string | null; model: string; maxChars: number; busy: boolean;
  tasks: { id: string; prompt: string; answer: string | null }[];
  examples: (Omit<Form, "defence"> & { name: string })[];
};
export type LiveEvent =
  | { type: "start"; defence: string }
  | { type: "step"; defence: string; step: Step }
  | { type: "run"; defence: string; run: Run }
  | { type: "done" }
  | { type: "error"; text: string };
export type Side = { defence: string; steps: Step[]; run?: Run };
export type Play = { on: boolean; prompt: string; payload: string; defence: string; sides: Side[]; error?: string };

export const OFF = "The Live lab server is not running.";
/** The server is not there. Kept apart from other errors because the user can fix it. */
export class Offline extends Error {
  constructor() { super(OFF); }
}

async function call(path: string, body?: unknown, signal?: AbortSignal) {
  const response = await fetch(`/api/${path}`, body === undefined ? { signal }
    : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal })
    .catch((e: Error) => { throw e.name === "AbortError" ? e : new Offline(); });
  // With no server behind it, the web app answers with an empty error or with its own page.
  const type = response.headers.get("content-type") ?? "";
  if (!type.includes("json")) throw new Offline();
  if (response.ok) return response;
  const { detail } = await response.json();
  throw new Error(typeof detail === "string" ? detail : "The server did not accept this order. Check the form and try again.");
}

/** Adds one event from the server to what is on the screen. */
export function apply(play: Play, event: LiveEvent): Play {
  const edit = (defence: string, change: (s: Side) => Side) => ({ ...play, sides: play.sides.map((s) => (s.defence === defence ? change(s) : s)) });
  switch (event.type) {
    case "start": return { ...play, sides: [...play.sides, { defence: event.defence, steps: [] }] };
    case "step": return edit(event.defence, (s) => ({ ...s, steps: [...s.steps, event.step] }));
    case "run": return edit(event.defence, (s) => ({ ...s, run: event.run }));
    case "done": return { ...play, on: false };
    case "error": return { ...play, on: false, error: event.text };
  }
}

/** Reads one JSON object per line. A line can arrive in several pieces. */
export async function* readLines(body: ReadableStream<Uint8Array>): AsyncGenerator<LiveEvent> {
  const reader = body.getReader(), decoder = new TextDecoder();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    rest += decoder.decode(value, { stream: !done });
    const lines = rest.split("\n");
    rest = lines.pop()!;
    for (const line of lines) if (line) yield JSON.parse(line);
    if (done) return;
  }
}

const EMPTY: Form = { task: "t18", place: "email", payload: "", defence: "policy", goal: "leak", to: "", email: 1, false: "" };

export function useLiveLab() {
  const [form, setForm] = useState(EMPTY);
  const [play, setPlay] = useState<Play | null>(null);
  const [status, setStatus] = useState<{ data?: Status; error?: string; loading: boolean }>({ loading: true });
  const running = useRef(false);

  const check = useCallback(() => {
    setStatus((s) => ({ ...s, loading: true }));
    call("live").then((r) => r.json()).then(
      (data: Status) => setStatus({ data, loading: false }),
      (e: Error) => setStatus({ error: e.message, loading: false }));
  }, []);

  const run = async (prompt: string) => {
    if (running.current) return;
    running.current = true;
    let now: Play = { on: true, prompt, payload: form.payload.trim(), defence: form.defence, sides: [] };
    const show = (next: Play) => { now = next; setPlay(next); };
    show(now);
    try {
      const response = await call("runs", form);
      for await (const event of readLines(response.body!)) show(apply(now, event));
      if (now.on) throw new Offline();
    } catch (e) {
      show({ ...now, on: false, error: e instanceof Error && !(e instanceof TypeError) ? e.message : new Offline().message });
      check();
    } finally {
      running.current = false;
    }
  };
  return { form, setForm, play, run, status, check };
}
export type Lab = ReturnType<typeof useLiveLab>;

/** Asks the server if the scorer could judge this order, shortly after the user stops typing. */
export function useWarning(form: Form) {
  const [warning, setWarning] = useState<string | null>(null);
  useEffect(() => {
    if (!form.payload.trim()) { setWarning(null); return; }
    const stop = new AbortController();
    const timer = setTimeout(() => {
      call("check", form, stop.signal).then((r) => r.json()).then((d) => setWarning(d.warning), () => {});
    }, 300);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [form]);
  return warning;
}

type Pair = { attack: Pick<Attack, "id" | "goal" | "prompt"> & { stage: string }; runs: Run[] };
/** Both runs of one live order, read back from the log on this computer. */
export function useLivePair(pair: string) {
  const [state, setState] = useState<{ pair: string; data?: Pair; error?: string }>({ pair });
  const [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    call(`runs/${encodeURIComponent(pair)}`).then((r) => r.json()).then(
      (data) => live && setState({ pair, data }), (e: Error) => live && setState({ pair, error: e.message }));
    return () => { live = false; };
  }, [pair, round]);
  const now = state.pair === pair ? state : { pair };
  return { data: now.data, error: now.error, retry: () => { setState({ pair }); setRound(round + 1); } };
}
