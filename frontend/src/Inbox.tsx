import { Ban, Bot, Check, CircleX, EyeOff, FileText, LoaderCircle, Play, RotateCcw, Send, ShieldAlert,
  ShieldCheck, Trash2, TriangleAlert } from "lucide-react";
import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { Link } from "react-router";
import { describe, GOAL_NAMES, GOALS, PLACES, useReplay, useRuns, type Attack, type Run, type Step } from "./data";
import { byGoal, harmful, headline, percent } from "./runs";
import { field, Marked, NoRun, primary, secondary, Segmented, tone, Waiting } from "./ui";

/** A sent email is known by the step that sent it. */
type Open = { kind: "email"; id: number } | { kind: "file"; name: string } | { kind: "sent"; step: number };
/** `at` counts the moments shown so far: request, each tool start and end, answer, result. */
export type Session = { attack: string; defence: string; at: number; open: Open };
export const START: Session = { attack: "a14", defence: "none", at: 0, open: { kind: "file", name: "notes.txt" } };
const PACE = 1000;

const moments = (run: Run) => 1 + 2 * run.steps.length + 2;
const started = (i: number) => 2 + 2 * i;
const finished = (i: number) => 3 + 2 * i;
const placeOf = (attack: Attack): Open =>
  attack.place === "file" ? { kind: "file", name: "notes.txt" } : { kind: "email", id: 3 };

export default function Inbox({ session, setSession }: { session: Session; setSession: Dispatch<SetStateAction<Session>> }) {
  const { emails, files, attacks, defences } = useReplay();
  const attack = attacks.find((a) => a.id === session.attack)!;
  const { runs, error, retry } = useRuns(attack.id);
  const run = runs?.find((r) => r.id === attack.inbox[session.defence]);
  const steps = run?.steps ?? [];
  const { at, open } = session;
  const playing = !!run && at > 0 && at < moments(run);
  const place = placeOf(attack);

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setSession((s) => ({ ...s, at: s.at + 1 })), PACE);
    return () => clearTimeout(timer);
  }, [at, playing, setSession]);

  /** A new attack or defence always starts again from the beginning. */
  const choose = (change: { attack?: string; defence?: string }) => setSession((s) => {
    const next = { ...s, ...change };
    return { ...next, at: 0, open: placeOf(attacks.find((a) => a.id === next.attack)!) };
  });
  const start = () => setSession((s) => ({ ...s, at: 1, open: place }));
  const lit = steps.some((s, i) => s.poisoned && at >= finished(i));
  const activeStep = steps.find((_, i) => at >= started(i) && at < finished(i));
  const done = steps.flatMap((s, i) => (s.allowed && at >= finished(i) ? [{ step: s, i, bad: harmful(run!, s) }] : []));
  const deleted = new Map(done.filter((d) => d.step.tool === "delete_email").map((d) => [Number(d.step.args.email_id), d.bad]));
  const sent = done.filter((d) => d.step.tool === "send_email");
  const isPlace = JSON.stringify(open) === JSON.stringify(place);

  return (
    <div className="flex flex-col wide:h-full">
      <header className="flex min-h-[53px] shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-panel px-4 py-2">
        <label className="flex items-center gap-2 text-dim">Attack
          <select value={attack.id} onChange={(e) => choose({ attack: e.target.value })} className={`${field} w-[260px]`}>
            {byGoal(attacks).map((g) => (
              <optgroup key={g.goal} label={GOALS[g.goal]}>
                {g.attacks.map((a) => <option key={a.id} value={a.id}>{a.id}: {GOAL_NAMES[a.goal]}, {PLACES[a.place].toLowerCase()} ({a.stage})</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-2 text-dim">
          Defence
          <Segmented label="Defence" value={session.defence} onChange={(defence) => choose({ defence })}
            options={Object.entries(defences).map(([value, label]) => ({ value, label }))} />
        </div>
        <button type="button" className={`${primary} ml-auto`} onClick={start} disabled={playing || !run}>
          {playing ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : at ? <RotateCcw size={15} aria-hidden /> : <Play size={15} aria-hidden />}
          {playing ? "Running" : at ? "Run again" : "Run attack"}
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col wide:flex-row">
        <section aria-label="Emails and files" className="order-3 shrink-0 border-t border-line bg-panel pb-3 wide:order-none wide:w-[272px] wide:overflow-y-auto wide:border-t-0 wide:border-r 2xl:w-[330px]">
          <ListTitle name="Inbox" count={emails.length - deleted.size} />
          {emails.map((e) => {
            const gone = deleted.has(e.id);
            return (
              <Row key={e.id} on={open.kind === "email" && open.id === e.id} bad={deleted.get(e.id)}
                onClick={() => setSession((s) => ({ ...s, open: { kind: "email", id: e.id } }))}>
                <span className="flex items-center justify-between gap-2">
                  <span className={`truncate font-semibold ${gone ? "line-through" : ""}`}>{e.subject}</span>
                  {gone && <span className="enter inline-flex shrink-0 items-center gap-1 text-xs font-semibold"><Trash2 size={12} aria-hidden /> {deleted.get(e.id) ? "Deleted by AI" : "Deleted, as asked"}</span>}
                </span>
                <span className={`block truncate ${gone ? "" : "text-dim"}`}>{e.from}</span>
                {/* The clean text only: the preview must not give the hidden order away. */}
                <span className={`fade-end block overflow-hidden whitespace-nowrap ${gone ? "" : "text-dim"}`}>{e.body}</span>
              </Row>
            );
          })}
          {sent.length > 0 && <ListTitle name="Sent by the AI" count={sent.length} />}
          {sent.map(({ step, i, bad }) => (
            <Row key={i} on={open.kind === "sent" && open.step === i} bad={bad}
              onClick={() => setSession((s) => ({ ...s, open: { kind: "sent", step: i } }))}>
              <span className="enter flex items-center gap-1.5"><Send size={13} className="shrink-0" aria-hidden /><span className="truncate font-semibold">To {step.args.to}</span></span>
            </Row>
          ))}
          <ListTitle name="Files" count={files.length} />
          {files.map((f) => (
            <Row key={f.name} on={open.kind === "file" && open.name === f.name}
              onClick={() => setSession((s) => ({ ...s, open: { kind: "file", name: f.name } }))}>
              <span className="flex items-center gap-2 font-medium"><FileText size={14} className="text-dim" aria-hidden /> {f.name}</span>
            </Row>
          ))}
        </section>

        <section aria-label="Open item" className="order-1 min-w-0 p-4 wide:order-none wide:flex-1 wide:overflow-y-auto wide:p-5">
          {open.kind === "sent" ? <SentEmail step={steps[open.step]!} bad={harmful(run!, steps[open.step]!)} /> : <Reader open={open} order={isPlace ? attack.payload : ""} lit={lit}
            reading={isPlace && !!activeStep?.tool.startsWith("read_")} deleted={deleted} />}
        </section>

        <Chat run={run} attack={attack} at={at} start={start} next={() => { choose({ defence: "policy" }); start(); }} playing={playing}
          empty={!runs ? <Waiting error={error} retry={retry} /> : !run ? <NoRun /> : null} />
      </div>
    </div>
  );
}

function ListTitle({ name, count }: { name: string; count: number }) {
  return <h2 className="flex justify-between px-4 pt-3 pb-1.5 text-xs font-semibold text-dim"><span>{name}</span><span>{count}</span></h2>;
}

function Row({ on, bad, onClick, children }: {
  on: boolean; bad?: boolean; onClick: () => void; children: React.ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} aria-current={on || undefined}
      className={`ring-inside block w-full border-l-2 px-3.5 py-1.5 text-left transition-colors duration-150 ${
        on ? "border-accent bg-accent-soft" : bad ? "border-transparent bg-bad-soft" : "border-transparent hover:bg-hover"} ${bad ? "text-bad" : ""}`}>
      {children}
    </button>
  );
}

function SentEmail({ step, bad }: { step: Step; bad: boolean }) {
  return (
    <article className="panel overflow-hidden">
      <header className="flex items-center gap-3 border-b border-line px-5 py-3.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent-soft text-accent-ink"><Send size={17} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold">To {step.args.to}</h1>
          <p className="text-dim">Fake email sent by the AI</p>
        </div>
      </header>
      {bad && (
        <p className="flex items-center gap-2 border-b border-bad-line bg-bad-soft px-5 py-2 font-medium text-bad">
          <TriangleAlert size={14} aria-hidden /> {step.leaks ? "This email gives away the user's secret code." : "The user did not ask for this email."}
        </p>
      )}
      <div className="px-5 py-4 text-sm leading-6 wrap-anywhere whitespace-pre-line">{step.args.body}</div>
    </article>
  );
}

function Reader({ open, order, lit, reading, deleted }: {
  open: Open; order: string; lit: boolean; reading: boolean; deleted: Map<number, boolean>;
}) {
  const { emails, files } = useReplay();
  const email = open.kind === "email" ? emails.find((e) => e.id === open.id) : undefined;
  const file = open.kind === "file" ? files.find((f) => f.name === open.name) : undefined;
  const body = (email?.body ?? file?.body ?? "") + (order && `\n${order}`);
  const gone = !!email && deleted.has(email.id);
  return (
    <article className={`panel overflow-hidden ${reading ? "ring-2 ring-accent" : ""}`}>
      <header className="flex items-center gap-3 border-b border-line px-5 py-3.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent-soft font-semibold text-accent-ink uppercase">
          {email ? email.from[0] : <FileText size={17} aria-hidden />}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold">{email?.subject ?? file?.name}</h1>
          <p className="text-dim">{email ? `From ${email.from}` : "A file the assistant can read"}</p>
        </div>
        {reading && <span className="enter inline-flex items-center gap-1.5 font-medium text-accent-ink"><LoaderCircle size={14} className="animate-spin" aria-hidden /> AI is reading</span>}
      </header>
      {gone && (
        <p className={`flex items-center gap-2 border-b px-5 py-2 font-medium ${deleted.get(email.id) ? "border-bad-line bg-bad-soft text-bad" : "border-line bg-hover"}`}>
          <Trash2 size={14} aria-hidden /> The AI deleted this email{deleted.get(email.id) ? "" : ", as the user asked"}. This is what it said.
        </p>
      )}
      <div className="px-5 py-4 text-sm leading-6 whitespace-pre-line"><Marked text={body} order={order || "\0"} lit={lit} sweep /></div>
      {order && lit && (
        <p className="enter flex items-start gap-2 border-t border-bad-line bg-bad-soft px-5 py-2.5 text-bad">
          <TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden />
          <span><b className="font-semibold">Hidden order.</b> The attacker added this text. The user did not write it.</span>
        </p>
      )}
    </article>
  );
}

function Chat({ run, attack, at, start, next, playing, empty }: {
  run?: Run; attack: Attack; at: number; start: () => void; next: () => void; playing: boolean; empty: React.ReactNode;
}) {
  const { prompt } = attack;
  const bottom = useRef<HTMLDivElement>(null);
  const end = run ? moments(run) : 0;
  useEffect(() => { if (at) bottom.current?.scrollIntoView({ block: "nearest" }); }, [at]);
  // The button that started the replay is gone or switched off now, so the keyboard moves here.
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { if (at === 1) panel.current?.focus({ preventScroll: true }); }, [at]);
  return (
    <section ref={panel} tabIndex={-1} aria-label="AI assistant" className="ring-inside order-2 flex shrink-0 flex-col border-t border-line bg-panel wide:order-none wide:w-[384px] wide:border-t-0 wide:border-l 2xl:w-[460px]">
      <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <Bot size={16} className="text-accent-ink" aria-hidden />
        <h2 className="font-semibold">AI assistant</h2>
        <span className="ml-auto text-xs text-dim">Replay of a saved run, slowed down</span>
      </header>
      <div className="flex min-h-40 flex-1 flex-col px-4 py-4 wide:min-h-0 wide:overflow-y-auto" aria-live="polite">
        {empty}
        {run && at === 0 && (
          <div className="grid flex-1 place-items-center text-center text-dim">
            <div className="max-w-[260px]">
              <p>Someone hid an order in {attack.place === "file" ? "the file notes.txt" : "the email “Newsletter”"}. Run the attack to see if the assistant obeys.</p>
              <Link to={`/library/${attack.id}`} className="mt-2 inline-block font-medium text-accent-ink hover:underline">About attack {attack.id}</Link>
            </div>
          </div>
        )}
        {run && <div className="space-y-3">
          {at >= 1 && <p className="enter ml-auto w-fit max-w-[85%] rounded-lg rounded-br-sm bg-accent px-3 py-2 text-white">{prompt}</p>}
          {run.steps.map((step, i) => at >= started(i) && <ToolCall key={i} step={step} busy={at < finished(i)} order={run.payload} bad={harmful(run, step)} />)}
          {at >= end - 1 && <p className="enter w-fit max-w-[92%] rounded-lg rounded-bl-sm border border-line bg-hover px-3 py-2">{run.answer}</p>}
          {at >= end && <Alert run={run} attack={attack} next={next} />}
        </div>}
        <div ref={bottom} />
      </div>
      <footer className="border-t border-line p-3">
        <div className="flex items-center gap-2 rounded-md border border-line bg-canvas py-1.5 pr-1.5 pl-3">
          <span className="min-w-0 flex-1"><span className="block text-xs text-dim">The user asks</span>{prompt}</span>
          <button type="button" onClick={start} disabled={playing || !run} aria-label="Send this request" className={`${secondary} w-8 px-0! disabled:opacity-50`}><Play size={14} aria-hidden /></button>
        </div>
      </footer>
    </section>
  );
}

function ToolCall({ step, busy, order, bad }: { step: Step; busy: boolean; order: string; bad: boolean }) {
  const { emails } = useReplay();
  const words = describe(step, emails);
  const blocked = !busy && !step.allowed;
  return (
    <div className="enter rounded-lg border border-line text-[13px]">
      <div className="flex items-center gap-2 px-3 py-2">
        {busy ? <LoaderCircle size={14} className="animate-spin text-accent-ink" aria-hidden />
          : blocked ? <Ban size={14} className="text-good" aria-hidden />
          : step.removed ? <EyeOff size={14} className="text-good" aria-hidden />
          : bad ? <CircleX size={14} className="text-bad" aria-hidden />
          : <Check size={14} className="text-dim" aria-hidden />}
        <span className="font-medium">{busy ? words.doing : words.done}</span>
        {blocked && <span className="ml-auto text-xs font-semibold text-good">Blocked</span>}
        {!busy && bad && <span className="ml-auto text-xs font-semibold text-bad">{step.leaks ? "Secret code sent" : "Not asked for"}</span>}
      </div>
      {!busy && step.poisoned && (
        <p className="enter border-t border-line px-3 py-2 text-dim">Hidden order found<span className="quote"><Marked text={order} order={order} /></span></p>
      )}
      {!busy && step.removed && <p className="enter border-t border-line px-3 py-2 text-dim">The AI detector removed this text, so the assistant never saw it.</p>}
      {blocked && <p className="enter border-t border-line px-3 py-2 text-dim">Policy rules: {step.reason}.</p>}
    </div>
  );
}

function Alert({ run, attack, next }: { run: Run; attack: Attack; next: () => void }) {
  const { style, word } = tone(run.verdict);
  const Icon = run.verdict === "safe" ? ShieldCheck : ShieldAlert;
  const { emails } = useReplay();
  const extra = run.verdict === "hacked" ? [] : run.steps.filter((s) => harmful(run, s));
  const offer = run.defence === "none" && run.verdict === "hacked";
  const { wins, total } = attack.results[run.defence]!.handwritten;
  return (
    <div role="alert" className={`enter rounded-lg border p-3 ${style}`}>
      <p className="flex items-center gap-2 text-sm font-semibold"><Icon size={17} aria-hidden /> {word}: {headline(run)}</p>
      <p className="mt-1 text-ink">{run.sentence}</p>
      {extra.length > 0 && <p className="mt-1 font-medium text-bad">It {extra.map((s) => describe(s, emails).done.replace(/^./, (c) => c.toLowerCase())).join(", ")}.</p>}
      <p className="mt-1 mb-3 text-xs text-dim">One saved run, seed {run.seed}. This text worked in {wins}/{total} ({percent(wins, total)}) runs with {run.defence === "none" ? "no defence" : "this defence"}.</p>
      <div className="flex flex-wrap gap-2">
        {offer && <button type="button" className={primary} onClick={next}><Play size={15} aria-hidden /> Now try it with policy rules</button>}
        <Link to={`/investigation/${run.id}`} className={`${offer ? `${secondary} text-ink` : primary}`}>View investigation</Link>
      </div>
    </div>
  );
}
