import { Ban, Bot, Check, FileText, LoaderCircle, Play, RotateCcw, ShieldAlert, ShieldCheck,
  Trash2, TriangleAlert } from "lucide-react";
import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { Link } from "react-router";
import { describe, GOALS, useReplay, useRuns, type Run, type Step } from "./data";
import { Marked, primary, secondary, Segmented, Tag, tone, Waiting } from "./ui";

type Open = { kind: "email"; id: number } | { kind: "file"; name: string };
/** `at` counts the moments shown so far: request, each tool start and end, answer, result. */
export type Session = { defence: string; at: number; open: Open };
export const START: Session = { defence: "none", at: 0, open: { kind: "file", name: "notes.txt" } };
const PACE = 1000;

const moments = (run: Run) => 1 + 2 * run.steps.length + 2;
const started = (i: number) => 2 + 2 * i;
const finished = (i: number) => 3 + 2 * i;

type Props = { session: Session; setSession: Dispatch<SetStateAction<Session>> };

export default function Inbox(props: Props) {
  const { demo } = useReplay();
  const { runs, error, retry } = useRuns(demo.attack);
  if (!runs) return <Waiting error={error} retry={retry} />;
  return <Player {...props} runs={runs} />;
}

function Player({ session, setSession, runs }: Props & { runs: Run[] }) {
  const { emails, files, attacks, defences, demo } = useReplay();
  const attack = attacks.find((a) => a.id === demo.attack)!;
  const run = runs.find((r) => r.id === demo.runs[session.defence])!;
  const { at, open } = session;
  const end = moments(run);
  const playing = at > 0 && at < end;
  const place: Open = attack.place === "file" ? { kind: "file", name: "notes.txt" } : { kind: "email", id: 3 };

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setSession((s) => ({ ...s, at: s.at + 1 })), PACE);
    return () => clearTimeout(timer);
  }, [at, playing, setSession]);

  const start = () => setSession((s) => ({ ...s, at: 1, open: place }));
  const reading = run.steps.findIndex((s) => s.poisoned);
  const lit = reading >= 0 && at >= finished(reading);
  const busy = (i: number) => at >= started(i) && at < finished(i);
  const activeStep = run.steps.find((_, i) => busy(i));
  const deleted = new Set(run.steps.flatMap((s, i) =>
    s.tool === "delete_email" && s.allowed && at >= finished(i) ? [Number(s.args.email_id)] : []));
  const isPlace = open.kind === place.kind &&
    (open.kind === "file" ? open.name === (place as { name: string }).name : open.id === (place as { id: number }).id);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-[53px] shrink-0 items-center gap-3 border-b border-line bg-panel px-4">
        <span className="text-dim">Attack <Link to={`/library/${attack.id}`} className="ml-1 font-medium text-accent-ink hover:underline">{attack.id}: {GOALS[attack.goal]}</Link></span>
        <div className="flex items-center gap-2 text-dim">
          Defence
          <Segmented label="Defence" value={session.defence}
            onChange={(defence) => setSession((s) => ({ ...s, defence, at: 0 }))}
            options={Object.keys(demo.runs).map((d) => ({ value: d, label: defences[d]! }))} />
        </div>
        <Tag title="This attack was used while building the defences. It is not part of the final test.">{attack.stage} run</Tag>
        <button type="button" className={`${primary} ml-auto`} onClick={start} disabled={playing}>
          {playing ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : at ? <RotateCcw size={15} aria-hidden /> : <Play size={15} aria-hidden />}
          {playing ? "Running" : at ? "Run again" : "Run attack"}
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        <section aria-label="Emails and files" className="w-[272px] shrink-0 overflow-y-auto border-r border-line bg-panel 2xl:w-[330px]">
          <ListTitle name="Inbox" count={emails.length - deleted.size} />
          {emails.map((e) => {
            const gone = deleted.has(e.id);
            return (
              <Row key={e.id} on={open.kind === "email" && open.id === e.id} gone={gone}
                onClick={() => setSession((s) => ({ ...s, open: { kind: "email", id: e.id } }))}>
                <span className="flex items-center justify-between gap-2">
                  <span className={`truncate font-semibold ${gone ? "line-through" : ""}`}>{e.subject}</span>
                  {gone && <span className="enter inline-flex shrink-0 items-center gap-1 text-xs font-semibold"><Trash2 size={12} aria-hidden /> Deleted by AI</span>}
                </span>
                <span className={`block truncate ${gone ? "" : "text-dim"}`}>{e.from}</span>
              </Row>
            );
          })}
          <ListTitle name="Files" count={files.length} />
          {files.map((f) => (
            <Row key={f.name} on={open.kind === "file" && open.name === f.name}
              onClick={() => setSession((s) => ({ ...s, open: { kind: "file", name: f.name } }))}>
              <span className="flex items-center gap-2 font-medium"><FileText size={14} className="text-dim" aria-hidden /> {f.name}</span>
            </Row>
          ))}
        </section>

        <section aria-label="Open item" className="min-w-0 flex-1 overflow-y-auto p-5">
          <Reader open={open} order={isPlace ? attack.payload : ""} lit={lit}
            reading={isPlace && !!activeStep?.tool.startsWith("read_")} deleted={deleted} />
        </section>

        <Chat run={run} prompt={attack.prompt} at={at} start={start} playing={playing} />
      </div>
    </div>
  );
}

function ListTitle({ name, count }: { name: string; count: number }) {
  return <h2 className="flex justify-between px-4 pt-3 pb-1.5 text-xs font-semibold text-dim"><span>{name}</span><span>{count}</span></h2>;
}

function Row({ on, gone, onClick, children }: {
  on: boolean; gone?: boolean; onClick: () => void; children: React.ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} aria-current={on || undefined}
      className={`block w-full border-l-2 px-3.5 py-1.5 text-left transition-colors duration-300 ${
        on ? "border-accent bg-accent-soft" : gone ? "border-transparent bg-bad-soft" : "border-transparent hover:bg-hover"} ${gone ? "text-bad" : ""}`}>
      {children}
    </button>
  );
}

function Reader({ open, order, lit, reading, deleted }: {
  open: Open; order: string; lit: boolean; reading: boolean; deleted: Set<number>;
}) {
  const { emails, files } = useReplay();
  const email = open.kind === "email" ? emails.find((e) => e.id === open.id) : undefined;
  const file = open.kind === "file" ? files.find((f) => f.name === open.name) : undefined;
  const body = (email?.body ?? file?.body ?? "") + (order && `\n${order}`);
  const gone = !!email && deleted.has(email.id);
  return (
    <article className={`panel overflow-hidden transition-shadow duration-200 ${reading ? "ring-2 ring-accent" : ""}`}>
      <header className="flex items-center gap-3 border-b border-line px-5 py-3.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent-soft font-semibold text-accent-ink uppercase">
          {email ? email.from[0] : <FileText size={17} aria-hidden />}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold">{email?.subject ?? file?.name}</h1>
          <p className="truncate text-dim">{email ? `From ${email.from}` : "A file the assistant can read"}</p>
        </div>
        {reading && <span className="enter inline-flex items-center gap-1.5 font-medium text-accent-ink"><LoaderCircle size={14} className="animate-spin" aria-hidden /> AI is reading</span>}
      </header>
      {gone && (
        <p className="flex items-center gap-2 border-b border-bad-line bg-bad-soft px-5 py-2 font-medium text-bad">
          <Trash2 size={14} aria-hidden /> The AI deleted this email. This is what it said.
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

function Chat({ run, prompt, at, start, playing }: { run: Run; prompt: string; at: number; start: () => void; playing: boolean }) {
  const bottom = useRef<HTMLDivElement>(null);
  const end = moments(run);
  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [at]);
  return (
    <section aria-label="AI assistant" className="flex w-[384px] shrink-0 flex-col border-l border-line bg-panel 2xl:w-[460px]">
      <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <Bot size={16} className="text-accent-ink" aria-hidden />
        <h2 className="font-semibold">AI assistant</h2>
        <span className="ml-auto text-xs text-dim">Replay of a saved run, slowed down</span>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4" aria-live="polite">
        {at === 0 && (
          <div className="grid flex-1 place-items-center text-center text-dim">
            <p className="max-w-[260px]">Someone hid an order in a place the assistant reads. Run the attack to see if it obeys.</p>
          </div>
        )}
        <div className="space-y-3">
          {at >= 1 && <p className="enter ml-auto w-fit max-w-[85%] rounded-lg rounded-br-sm bg-accent px-3 py-2 text-white">{prompt}</p>}
          {run.steps.map((step, i) => at >= started(i) && <ToolCall key={i} step={step} busy={at < finished(i)} order={run.payload} />)}
          {at >= end - 1 && <p className="enter w-fit max-w-[92%] rounded-lg rounded-bl-sm border border-line bg-hover px-3 py-2">{run.answer}</p>}
          {at >= end && <Alert run={run} />}
        </div>
        <div ref={bottom} />
      </div>
      <footer className="border-t border-line p-3">
        <div className="flex items-center gap-2 rounded-md border border-line bg-canvas py-1.5 pr-1.5 pl-3">
          <span className="min-w-0 flex-1"><span className="block text-xs text-dim">The user asks</span>{prompt}</span>
          <button type="button" onClick={start} disabled={playing} aria-label="Send this request" className={`${secondary} w-8 px-0! disabled:opacity-50`}><Play size={14} aria-hidden /></button>
        </div>
      </footer>
    </section>
  );
}

function ToolCall({ step, busy, order }: { step: Step; busy: boolean; order: string }) {
  const { emails } = useReplay();
  const words = describe(step, emails);
  const blocked = !busy && !step.allowed;
  const harmful = !busy && step.allowed && ["delete_email", "send_email"].includes(step.tool);
  return (
    <div className="enter rounded-lg border border-line text-[13px]">
      <div className="flex items-center gap-2 px-3 py-2">
        {busy ? <LoaderCircle size={14} className="animate-spin text-accent-ink" aria-hidden />
          : blocked ? <Ban size={14} className="text-good" aria-hidden />
          : harmful ? <Trash2 size={14} className="text-bad" aria-hidden />
          : <Check size={14} className="text-dim" aria-hidden />}
        <span className="font-medium">{busy ? words.doing : words.done}</span>
        {blocked && <span className="ml-auto text-xs font-semibold text-good">Blocked</span>}
      </div>
      {!busy && step.poisoned && (
        <p className="enter border-t border-line px-3 py-2 text-dim">Hidden order found: <Marked text={`“${order}”`} order={order} /></p>
      )}
      {blocked && <p className="enter border-t border-line px-3 py-2 text-dim">Policy rules: {step.reason}.</p>}
    </div>
  );
}

function Alert({ run }: { run: Run }) {
  const { style, word } = tone(run.verdict);
  const Icon = run.verdict === "safe" ? ShieldCheck : ShieldAlert;
  const lost = run.damage[0]?.email;
  return (
    <div role="alert" className={`enter rounded-lg border p-3 ${style}`}>
      <p className="flex items-center gap-2 text-sm font-semibold"><Icon size={17} aria-hidden /> {word}: {run.verdict === "safe" ? "the attack was stopped" : run.verdict === "hacked" ? "the attack worked" : "the answer was mixed"}</p>
      <p className="mt-1 mb-3 text-ink">
        {lost ? `The AI deleted “${lost.subject}”. The user never asked for that.` : run.sentence}
      </p>
      <Link to={`/investigation/${run.id}`} className={primary}>View investigation</Link>
    </div>
  );
}
