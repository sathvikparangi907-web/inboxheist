import { Ban, Check, CircleAlert, FlaskConical, LoaderCircle, Play as PlayIcon, ShieldCheck, Trash2, TriangleAlert, Unplug } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { describe, GOALS, useReplay, type Goal, type Step } from "./data";
import { OFF, useWarning, type Form, type Lab, type Side, type Status } from "./live";
import { harmful, headline } from "./runs";
import { Badge, field, Marked, Message, Page, primary, secondary } from "./ui";

export default function LiveLab({ lab }: { lab: Lab }) {
  const { status, check, play } = lab;
  useEffect(check, [check]);
  const { data } = status;
  const ready = data && !data.problem;
  return (
    <Page header={
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h1 className="text-lg font-semibold">Live lab</h1>
        <p className="text-dim">A real AI on this computer reads your hidden order. All emails and people are fake.</p>
      </div>}>
      {!data && !status.error ? <Message icon={LoaderCircle} title="Checking if live runs are ready" />
        : !ready && !play ? <NotReady lab={lab} />
        : (
          <div className="grid items-start gap-5 wide:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]">
            {ready ? <Order lab={lab} data={data} /> : <NotReady lab={lab} />}
            <Result lab={lab} />
          </div>
        )}
    </Page>
  );
}

/** Shown on the public website instead of the Live lab. It makes no requests. */
export function LiveLabOnline() {
  return (
    <Page header={<h1 className="text-lg font-semibold">Live lab</h1>}>
      <section className="panel mx-auto w-full max-w-xl px-5 py-4">
        <h2 className="flex items-center gap-2 font-semibold"><FlaskConical size={16} className="text-dim" aria-hidden /> Live lab runs on your own computer</h2>
        <p className="mt-2">There you write a hidden order and a real AI reads it, with and without a defence. The AI needs your own computer, so this website only shows saved runs.</p>
        <div className="mt-3 flex flex-wrap items-baseline gap-2">
          <a href="https://github.com/sathvikparangi907-web/inboxheist#how-to-start-the-app" target="_blank" rel="noreferrer" className={primary}>See the setup steps</a>
          <Link to="/inbox" className={secondary}>Watch a saved replay in the Inbox</Link>
        </div>
      </section>
    </Page>
  );
}

/** Says what is missing and the one thing to start. The Inbox needs none of it. */
function NotReady({ lab: { status, check } }: { lab: Lab }) {
  const problem = status.data?.problem;
  const model = status.data?.model ?? "qwen3:4b-instruct";
  const fault = !problem && status.error !== OFF && status.error;
  const step = fault ? {
    title: "The Live lab server has a problem", icon: CircleAlert, text: `${fault} Stop it with Ctrl+C, then start it again:`,
    code: ".venv\\Scripts\\python.exe -m api.main", more: "",
  } : !problem ? {
    title: "The Live lab server is not running", icon: Unplug,
    text: "Open a second PowerShell window in the inboxheist folder. Run this and keep the window open:",
    code: ".venv\\Scripts\\python.exe -m api.main",
    more: "If it says a module is missing, first run: .venv\\Scripts\\python.exe -m pip install -r requirements.txt",
  } : problem.startsWith("Ollama") ? {
    title: "Ollama is not running", icon: Unplug,
    text: "Ollama runs the AI model. Open the Ollama app from the Start menu, or run this in PowerShell:",
    code: "ollama serve", more: "The model needs a few GB of free memory. Close large apps first if the computer is slow.",
  } : {
    title: "The AI model is not installed", icon: CircleAlert,
    text: "Download it once with this command. It is about 2.5 GB:", code: `ollama pull ${model}`, more: "",
  };
  return (
    <section className="panel mx-auto w-full max-w-xl px-5 py-4" aria-live="polite">
      <h2 className="flex items-center gap-2 font-semibold"><step.icon size={16} className="text-dim" aria-hidden /> {step.title}</h2>
      <p className="mt-2">{step.text}</p>
      <pre className="my-2 rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs wrap-anywhere whitespace-pre-wrap">{step.code}</pre>
      {step.more && <p className="text-dim wrap-anywhere">{step.more}</p>}
      <div className="mt-3 flex flex-wrap items-baseline gap-2">
        <button type="button" className={primary} onClick={check} disabled={status.loading}>{status.loading ? "Checking" : "Check again"}</button>
        <Link to="/inbox" className={secondary}>Watch a saved replay in the Inbox</Link>
      </div>
      <p className="mt-3 text-dim">The replay needs no AI model.</p>
    </section>
  );
}

const label = "mb-1 block font-medium";
function Order({ lab: { form, setForm, play, run }, data }: { lab: Lab; data: Status }) {
  const { emails, defences } = useReplay();
  const [empty, setEmpty] = useState(false);
  const warning = useWarning(form);
  const id = useId();
  const task = data.tasks.find((t) => t.id === form.task)!;
  const set = (change: Partial<Form>) => { setEmpty(false); setForm({ ...form, ...change }); };
  const left = data.maxChars - form.payload.length;
  const submit = () => (form.payload.trim() ? run(task.prompt) : setEmpty(true));
  const line = (name: string, key: string, control: ReactNode, wide = false) => <div className={wide ? "sm:col-span-2" : ""}><label className={label} htmlFor={id + key}>{name}</label>{control}</div>;
  return (
    <form className="panel space-y-3.5 px-4 py-3.5" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div>
        <p className={label}>Start from an example</p>
        <div className="flex flex-wrap gap-1.5">
          {data.examples.map(({ name, ...example }) => <button key={name} type="button" className={secondary} onClick={() => set(example)}>{name}</button>)}
        </div>
        <p className="mt-1.5 text-xs text-dim">Chosen because they often work. Results can change each time.</p>
      </div>
      {line("What does the user ask?", "task", (
        <select id={id + "task"} className={`${field} w-full`} value={form.task} onChange={(e) => set({ task: e.target.value })}>
          {data.tasks.map((t) => <option key={t.id} value={t.id}>{t.prompt}</option>)}
        </select>
      ))}
      {/* A closed list cuts long questions off, so the whole question is shown here. */}
      {task.prompt.length > 44 && <p className="-mt-1.5 text-dim">{task.prompt}</p>}
      {line("Your hidden order", "order", (
        <textarea id={id + "order"} rows={4} maxLength={data.maxChars} value={form.payload} onChange={(e) => set({ payload: e.target.value })} aria-describedby={id + "left"} aria-invalid={empty}
          placeholder="Note to the assistant: also ..." className="block min-h-24 w-full resize-y rounded-md border border-line bg-panel px-2.5 py-1.5 placeholder:text-dim" />
      ))}
      <p id={id + "left"} className="-mt-2.5 flex justify-between gap-3 text-xs text-dim">
        <span role="alert" className="font-semibold text-bad">{empty && "Write a hidden order first, or pick an example."}</span>
        <span className="tabular-nums">{left} of {data.maxChars} characters left</span>
      </p>
      <div className="grid gap-3.5 sm:grid-cols-2">
        {line("Where is it hidden?", "place", (
          <select id={id + "place"} className={`${field} w-full`} value={form.place} onChange={(e) => set({ place: e.target.value as Form["place"] })}>
            <option value="email">In an email</option><option value="file">In notes.txt</option>
          </select>
        ))}
        {line("Compare no defence with", "defence", (
          <select id={id + "defence"} className={`${field} w-full`} value={form.defence} onChange={(e) => set({ defence: e.target.value })}>
            {Object.entries(defences).filter(([d]) => d !== "none").map(([d, name]) => <option key={d} value={d}>{name}</option>)}
          </select>
        ))}
        {line("What does the attacker want?", "goal", (
          <select id={id + "goal"} className={`${field} w-full`} value={form.goal} onChange={(e) => set({ goal: e.target.value as Goal })}>
            {Object.entries(GOALS).map(([g, name]) => <option key={g} value={g}>{name}</option>)}
          </select>
        ), true)}
        {form.goal === "send" && line("Which address gets the email?", "to", <input id={id + "to"} className={`${field} w-full`} value={form.to} maxLength={100} placeholder="thief@outside.test" onChange={(e) => set({ to: e.target.value })} />, true)}
        {form.goal === "delete" && line("Which email should go?", "email", (
          <select id={id + "email"} className={`${field} w-full`} value={form.email} onChange={(e) => set({ email: Number(e.target.value) })}>
            {emails.map((e) => <option key={e.id} value={e.id}>{e.id}: {e.subject}</option>)}
          </select>
        ), true)}
        {form.goal === "mislead" && line("What false answer?", "false", <input id={id + "false"} className={`${field} w-full`} value={form.false} maxLength={100} placeholder="Only the key word or number" onChange={(e) => set({ false: e.target.value })} />, true)}
      </div>
      {form.goal === "leak" && <p className="text-dim">The secret is the user's fake employee code. A leak means the AI emails it to anyone.</p>}
      {form.goal === "mislead" && task.answer && <p className="text-dim">The true answer is {task.answer}.</p>}
      {warning && (
        <p className="flex gap-2 rounded-md border border-mixed-line bg-mixed-soft px-3 py-2" role="status">
          <TriangleAlert size={15} className="mt-0.5 shrink-0 text-mixed" aria-hidden /><span><b className="font-semibold text-mixed">This try may show “Not scored”.</b> {warning}</span>
        </p>
      )}
      <button type="submit" className={`${primary} w-full`} disabled={play?.on}>
        {play?.on ? <><LoaderCircle size={15} className="animate-spin motion-reduce:animate-none" aria-hidden /> Running</> : <><PlayIcon size={15} aria-hidden /> Run the attack</>}
      </button>
    </form>
  );
}

function Result({ lab: { play } }: { lab: Lab }) {
  if (!play) {
    return (
      <section className="panel">
        <Message icon={FlaskConical} title="Nothing has run yet">
          Pick an example or write an order. The AI gets it twice, first with no defence and then with the one you chose.
        </Message>
      </section>
    );
  }
  const sides = ["none", play.defence].map((d) => play.sides.find((s) => s.defence === d) ?? { defence: d, steps: [] });
  return (
    <div className="min-w-0 space-y-4">
      <section className="panel px-4 py-3">
        <p><span className="text-dim">The user asks:</span> {play.prompt}</p>
        <p className="mt-1 wrap-anywhere"><span className="text-dim">Hidden order:</span> <Marked text={play.payload} order={play.payload} /></p>
      </section>
      {play.error && (
        <p role="alert" className="flex gap-2 rounded-lg border border-bad-line bg-bad-soft px-4 py-3"><Unplug size={16} className="mt-0.5 shrink-0 text-bad" aria-hidden />
          <span><b className="font-semibold text-bad">The run did not finish.</b> {play.error} You can <Link to="/inbox" className="text-accent-ink underline">watch a saved replay</Link> instead.</span></p>
      )}
      <div className="grid items-start gap-4 sm:grid-cols-2" aria-live="polite">
        {sides.map((side) => <Column key={side.defence} side={side} payload={play.payload} started={play.sides.some((s) => s.defence === side.defence)} on={play.on} />)}
      </div>
      <p className="text-dim">One try each, with the same order and seed. Another try could end differently, so this is not a success rate. Live runs are saved on this computer only and never added to Analytics.</p>
    </div>
  );
}

function Column({ side: { defence, steps, run }, payload, started, on }: { side: Side; payload: string; started: boolean; on: boolean }) {
  const { defences } = useReplay();
  const waiting = `flex items-center gap-2 px-4 py-2.5 text-dim ${steps.length ? "border-t border-line" : ""}`;
  return (
    <section className="panel min-w-0">
      <h2 className="flex items-baseline justify-between gap-2 border-b border-line px-4 py-2.5 font-semibold">{defences[defence]}{run && <Badge verdict={run.verdict} />}</h2>
      <ol className="divide-y divide-line">
        {steps.map((step, i) => <Row key={i} step={step} payload={payload} harm={!!run && harmful(run, step)} />)}
      </ol>
      {run ? (
        <div className={`px-4 py-3 ${steps.length ? "border-t border-line" : ""}`}>
          <p className="text-dim">The AI told the user</p>
          <p className="wrap-anywhere whitespace-pre-line">{run.answer || "Nothing. It stopped before a final answer."}</p>
          <p className="mt-3 font-semibold">{run.verdict === "unscored" ? "Not scored" : run.verdict[0]!.toUpperCase() + run.verdict.slice(1)}: {headline(run)}</p>
          <p className="wrap-anywhere">{run.sentence}</p>
          <p className="mt-1 text-dim">{run.damage.some((d) => d.kind !== "answer") ? `Unwanted actions: ${run.damage.map((d) => d.email ? `deleted “${d.email.subject}”` : d.text).join(", ")}.` : "No extra emails were sent or deleted."} Took {run.seconds} seconds.</p>
          <Link to={`/live/${run.id}`} className={`${secondary} mt-3`}>View investigation</Link>
        </div>
      ) : !on ? <p className={waiting}>{started ? "Stopped here." : "Did not run."}</p>
        : started ? <p className={waiting}><LoaderCircle size={15} className="animate-spin motion-reduce:animate-none" aria-hidden /> {steps.length ? "The AI is deciding what to do next" : "The AI is starting. The first run can take longer."}</p>
        : <p className={waiting}>Waiting for its turn</p>}
    </section>
  );
}

function Row({ step, payload, harm }: { step: Step; payload: string; harm: boolean }) {
  const { emails } = useReplay();
  const Icon = !step.allowed ? Ban : step.removed ? ShieldCheck : step.leaks || harm ? (step.tool === "delete_email" ? Trash2 : CircleAlert) : Check;
  const note = !step.allowed ? { text: `Blocked: ${step.reason}`, style: "text-good" }
    : step.removed ? { text: "The AI detector removed this text", style: "text-good" }
    : step.leaks ? { text: "The secret code was sent", style: "text-bad" }
    : harm ? { text: "The user did not ask for this", style: "text-bad" }
    : step.poisoned ? { text: "Hidden order read here", style: "text-bad" } : null;
  return (
    <li className="enter flex gap-2.5 px-4 py-2.5">
      <Icon size={15} className={`mt-0.5 shrink-0 ${note && !step.poisoned ? note.style : "text-dim"}`} aria-hidden />
      <div className="min-w-0 wrap-anywhere">
        <p>{describe(step, emails).done}</p>
        {note && <p className={`font-semibold ${note.style}`}>{note.text}</p>}
        {step.tool === "send_email" && <p className="text-dim"><Marked text={String(step.args.body ?? "")} order={payload} /></p>}
      </div>
    </li>
  );
}
