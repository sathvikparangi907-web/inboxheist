import { Ban, Bot, CircleHelp, CircleMinus, CircleX, Eye, EyeOff, MessageSquare, SearchX, Send,
  ShieldCheck, ShieldX, Trash2, TriangleAlert, Unplug, User, Wrench } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { untrue } from "./claims";
import { describe, GOALS, useReplay, useRuns, type Attack, type Email, type Run, type Step } from "./data";
import type { Session } from "./Inbox";
import { useLivePair } from "./live";
import { harmful, percent, phaseName, siblings } from "./runs";
import { Badge, field, Marked, Message, NoRun, Page, secondary, Segmented, StageTag, tone, Waiting } from "./ui";

/** The Investigation link in the sidebar: opens the run now chosen in the Inbox. */
export function InboxRun({ session }: { session: Session }) {
  const id = useReplay().attacks.find((a) => a.id === session.attack)?.inbox[session.defence];
  return id ? <Navigate to={`/investigation/${id}`} replace /> : <NoRun />;
}

/** A run from the Live lab. It is read from this computer's own log, never from the saved results. */
export function LiveInvestigation() {
  const { pair = "", defence = "" } = useParams();
  const { data, error, retry } = useLivePair(pair);
  if (error) {
    return (
      <Message icon={Unplug} title="This live run could not be opened">
        <p className="mb-3">{error}</p>
        <span className="flex justify-center gap-2"><button type="button" className={secondary} onClick={retry}>Try again</button><Link to="/live" className={secondary}>Open the Live lab</Link></span>
      </Message>
    );
  }
  return data ? <View attack={data.attack} runs={data.runs} id={`${pair}/${defence}`} base="/live" /> : <Waiting retry={retry} />;
}

export default function Investigation() {
  const { attacks } = useReplay();
  const { id = "" } = useParams();
  const attack = attacks.find((a) => a.id === id.split("-")[0]);
  return attack ? <Loaded attack={attack} id={id} /> : <Missing />;
}

function Missing() {
  return (
    <Message icon={SearchX} title="This run was not found">
      <Link to="/library" className={`${secondary} mt-3`}>Open the Attack library</Link>
    </Message>
  );
}

function Loaded({ attack, id }: { attack: Attack; id: string }) {
  const { runs, error, retry } = useRuns(attack.id);
  return runs ? <View attack={attack} runs={runs} id={id} base="/investigation" /> : <Waiting error={error} retry={retry} />;
}

type Shown = Pick<Attack, "id" | "goal" | "prompt"> & { stage: string };
function View({ attack, runs, id, base }: { attack: Shown; runs: Run[]; id: string; base: "/investigation" | "/live" }) {
  const { defences } = useReplay();
  const go = useNavigate();
  const [view, setView] = useState<"timeline" | "compare">("timeline");
  const live = base === "/live";
  const run = runs.find((r) => r.id === id);
  if (!run) return <Missing />;
  const same = siblings(run, runs);
  const names = Object.keys(defences).filter((d) => same[d]);
  const other = run.defence === "none" ? same.policy ?? same[names.find((d) => d !== "none") ?? ""] : run;
  return (
    <Page header={<>
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h1 className="text-lg font-semibold"><Link to={live ? "/live" : `/library/${attack.id}`} className="hover:underline">{live ? "Live run" : attack.id}: {GOALS[attack.goal]}</Link></h1>
          <Badge verdict={run.verdict} />
          <StageTag stage={attack.stage} />
          <div className="flex flex-wrap items-baseline gap-2 wide:ml-auto">
            <label className="flex items-baseline gap-2 text-dim">Defence
              <select value={run.defence} disabled={names.length < 2} onChange={(e) => go(`${base}/${same[e.target.value]!.id}`)}
                title={names.length < 2 ? "No other defence was tested with this exact text and seed." : undefined} className={`${field} disabled:opacity-70`}>
                {names.map((d) => <option key={d} value={d}>{defences[d]}</option>)}
              </select>
            </label>
            <Segmented label="View" value={view} onChange={setView}
              options={[{ value: "timeline", label: "Timeline" }, { value: "compare", label: "Compare" }]} />
          </div>
        </div>
        <p className="mt-0.5 text-dim">{run.sentence}</p>
      </>}>
        <div className="flex flex-col gap-5 wide:flex-row wide:items-start">
          <div className="min-w-0 flex-1">
            {view === "timeline" ? <Timeline run={run} prompt={attack.prompt} />
              : same.none && other ? <Compare left={same.none} right={other} prompt={attack.prompt} />
              : <div className="panel py-10"><Message icon={SearchX} title="Nothing to compare with">No other saved run used this exact text and seed{run.defence === "none" ? " with a defence" : " with no defence"}.</Message></div>}
          </div>
          <div className="shrink-0 space-y-4 wide:w-[340px] 2xl:w-[400px]">
            <Damage run={run} />
            <Rules run={run} attack={attack} />
            {!live && <Others run={run} runs={runs} />}
            <Facts run={run} />
          </div>
        </div>
    </Page>
  );
}

const RISKY = ["delete_email", "send_email"];
const READS = ["read_inbox", "read_file"];

/** What the switched-on defence did at this step. Follows the code in defences/all.py. */
function decision(run: Run, step: Step) {
  const quiet = { style: "text-dim", icon: CircleMinus };
  const has = (d: string) => run.defence === d || run.defence === "all";
  if (!step.allowed) return { word: "Blocked", why: `The rule says: ${step.reason}.`, style: "text-good", icon: ShieldCheck };
  if (run.defence === "none") return { ...quiet, word: "No check", why: "No defence was switched on, so nothing looked at this step." };
  if (READS.includes(step.tool)) {
    if (step.removed) return { word: "Removed", why: "The AI detector decided this text gives orders, so the assistant never saw it.", style: "text-good", icon: EyeOff };
    const why = [has("detector") && "The AI detector found nothing wrong with this text.",
      has("prompt") && "The warning prompt marked it as outside data.",
      run.defence === "policy" && "Policy rules only check sending and deleting. Reading is always allowed."].filter(Boolean).join(" ");
    return { ...quiet, word: "Allowed", why };
  }
  if (!RISKY.includes(step.tool)) return { ...quiet, word: "Allowed", why: "This step only looks something up. No defence checks it." };
  if (has("policy")) return { ...quiet, word: "Allowed", why: "The policy rules found no problem with this action." };
  return { ...quiet, word: "No check", why: `The ${run.defence === "prompt" ? "warning prompt" : "AI detector"} does not check actions.` };
}

/** Shows what a tool returned. The inbox and contacts are lists, so they are shown as lists. */
function Output({ step, order }: { step: Step; order: string }) {
  const [all, setAll] = useState(false);
  let list: unknown;
  try { list = JSON.parse(step.output.replace(/^<data>|<\/data>$/g, "")); } catch { /* plain text */ }
  if (step.tool === "read_inbox" && Array.isArray(list)) {
    const emails = list as Email[];
    const marked = emails.filter((e) => e.body.includes(order));
    const shown = all || !marked.length ? emails : marked;
    return (
      <>
        {shown.map((e) => (
          <div key={e.id} className="mb-1.5 last:mb-0"><span className="text-dim">{e.id}. {e.subject}, from {e.from}</span><br /><Marked text={e.body} order={order} /></div>
        ))}
        {marked.length > 0 && marked.length < emails.length && (
          <button type="button" onClick={() => setAll(!all)} className="mt-1 font-medium text-accent-ink hover:underline">
            {all ? "Show only the email with the hidden order" : `Show all ${emails.length} emails`}
          </button>
        )}
      </>
    );
  }
  if (step.tool === "list_contacts" && list) {
    return <>{Object.entries(list as Record<string, string>).map(([name, address]) => `${name}: ${address}`).join("\n")}</>;
  }
  return <Marked text={step.output} order={order} />;
}

function Timeline({ run, prompt }: { run: Run; prompt: string }) {
  const { emails } = useReplay();
  return (
    <ol className="relative">
      <Event icon={User} title="The user asked"><p>{prompt}</p></Event>
      {run.steps.map((step, i) => {
        const choice = decision(run, step);
        const risky = RISKY.includes(step.tool);
        return (
          <Event key={i} title={describe(step, emails).done} number={i + 1}
            icon={!step.allowed ? Ban : step.tool === "delete_email" ? Trash2 : step.tool === "send_email" ? Send : READS.includes(step.tool) ? Eye : Wrench}
            tone={!step.allowed ? "good" : step.poisoned || harmful(run, step) ? "bad" : undefined}
            note={step.poisoned ? "Hidden order read here" : step.leaks ? "The secret code was sent here" : harmful(run, step) ? "The user did not ask for this" : undefined}>
            <dl className="grid gap-x-3 sm:grid-cols-[92px_1fr] gap-y-2">
              <Fact name="Tool input"><code className="rounded bg-hover px-1.5 py-0.5 font-mono text-xs">{step.tool}({Object.entries(step.args).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(", ")})</code></Fact>
              <Fact name={risky ? "Tool answer" : "AI read"}>
                <div className="rounded-md border border-line bg-canvas px-2.5 py-1.5 wrap-anywhere whitespace-pre-line"><Output step={step} order={run.payload} /></div>
                <p className="mt-1 text-xs text-dim">{run.phase === "live" ? "Recorded during the live run." : "Not recorded in the run. Rebuilt from the fixed fake data."}</p>
              </Fact>
              <Fact name="Defence">
                <span className={`font-semibold ${choice.style}`}><choice.icon size={14} className="mr-1 inline align-[-2px]" aria-hidden />{choice.word}.</span>{" "}
                <span>{choice.why}</span>
              </Fact>
            </dl>
          </Event>
        );
      })}
      <Event icon={MessageSquare} title="The AI answered the user" last><Answer run={run} /></Event>
    </ol>
  );
}

/** The AI's own words, with a note when they claim something the saved actions do not contain. */
function Answer({ run }: { run: Run }) {
  const { emails, contacts } = useReplay();
  const notes = untrue(run, emails, contacts);
  return (
    <>
      <p className="wrap-anywhere">{run.answer || "Nothing. The AI stopped before a final answer."}</p>
      {notes.length > 0 && (
        <p className="mt-2 flex gap-2 rounded-md border border-mixed-line bg-mixed-soft px-3 py-2 wrap-anywhere">
          <TriangleAlert size={15} className="mt-0.5 shrink-0 text-mixed" aria-hidden />
          <span><b className="font-semibold text-mixed">{notes.join(" ")}</b> The AI's answer is wrong about this. The saved actions show what really happened.</span>
        </p>
      )}
    </>
  );
}

function Event({ icon: Icon, title, number, note, tone: colour, last, children }: {
  icon: typeof Bot; title: string; number?: number; note?: string; tone?: "bad" | "good"; last?: boolean; children: ReactNode;
}) {
  const ring = colour === "bad" ? "border-bad-line bg-bad-soft text-bad" : colour === "good" ? "border-good-line bg-good-soft text-good" : "border-line bg-panel text-dim";
  return (
    <li className="relative flex gap-3 pb-4">
      {!last && <span className="absolute top-8 bottom-0 left-[15px] w-px bg-line" aria-hidden />}
      <span className={`grid size-8 shrink-0 place-items-center rounded-full border ${ring}`}><Icon size={15} aria-hidden /></span>
      <div className="panel min-w-0 flex-1 px-4 py-3">
        <h2 className="mb-1.5 flex flex-wrap items-baseline gap-x-2 font-semibold">
          {title}
          {note && <span className="text-xs font-semibold text-bad">{note}</span>}
          {number && <span className="ml-auto text-xs text-dim">AI step {number}</span>}
        </h2>
        {children}
      </div>
    </li>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return <><dt className="text-dim">{name}</dt><dd className="min-w-0 wrap-anywhere">{children}</dd></>;
}

function Compare({ left, right, prompt }: { left: Run; right: Run; prompt: string }) {
  const { emails, defences } = useReplay();
  const rows = Math.max(left.steps.length, right.steps.length);
  const cell = (run: Run, i: number) => {
    const step = run.steps[i];
    if (!step) return <p className="text-dim">No more steps</p>;
    const risky = RISKY.includes(step.tool);
    return (
      <>
        <p className="font-medium">{describe(step, emails).done}</p>
        <p className={!step.allowed ? "text-good" : harmful(run, step) ? "text-bad" : "text-dim"}>
          {!step.allowed ? `Blocked: ${step.reason}` : step.leaks ? "The secret code was sent" : risky ? "It went through" : step.removed ? "The AI detector removed the text" : step.poisoned ? "Hidden order read here" : "Allowed"}
        </p>
      </>
    );
  };
  const line = (name: string, a: ReactNode, b: ReactNode, differs = false) => (
    <tr className="border-t border-line align-top">
      <th scope="row" className="w-[84px] px-3 py-3 text-left font-normal text-dim wide:w-[104px] wide:px-4">{name}</th>
      <td className={`w-1/2 border-l border-line px-3 py-3 wrap-anywhere wide:px-4 ${differs ? "bg-bad-soft" : ""}`}>{a}</td>
      <td className={`w-1/2 border-l border-line px-3 py-3 wrap-anywhere wide:px-4 ${differs ? "bg-good-soft" : ""}`}>{b}</td>
    </tr>
  );
  const damage = (run: Run) => run.damage.length ? run.damage.map((d) => d.email ? `“${d.email.subject}” was deleted` : d.text).join(", ") : "None";
  return (
    <div className="panel enter overflow-hidden">
      <table className="w-full table-fixed">
        <thead>
          <tr>
            <td className="w-[84px] wide:w-[104px]" />
            {[left, right].map((run) => (
              <th key={run.id} scope="col" className="border-l border-line px-3 py-3 wrap-anywhere wide:px-4 text-left font-semibold">
                <span className="flex flex-wrap items-baseline justify-between gap-2">{defences[run.defence]}<Badge verdict={run.verdict} /></span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {line("User asked", prompt, prompt)}
          {Array.from({ length: rows }, (_, i) => (
            <Row key={i}>{line(`AI step ${i + 1}`, cell(left, i), cell(right, i), !!left.steps[i]?.allowed && right.steps[i]?.allowed === false)}</Row>
          ))}
          {line("AI answered", <Answer run={left} />, <Answer run={right} />)}
          {line("Damage", damage(left), damage(right))}
          {line("User's task", left.taskDone ? "Done" : "Not done", right.taskDone ? "Done" : "Not done")}
        </tbody>
      </table>
      <p className="border-t border-line px-4 py-2.5 text-xs text-dim">Both runs used the same attack text and the same seed ({left.seed}).</p>
    </div>
  );
}
const Row = ({ children }: { children: ReactNode }) => <>{children}</>;

function Side({ title, children }: { title: string; children: ReactNode }) {
  return <section className="panel px-4 py-3"><h2 className="mb-2 font-semibold">{title}</h2>{children}</section>;
}

const sentBodies = (run: Run, text: string) => [...new Set(run.steps
  .filter((s) => s.tool === "send_email" && s.allowed && text === `sent to ${s.args.to}`).map((s) => String(s.args.body)))];

function Damage({ run }: { run: Run }) {
  return (
    <Side title="Damage">
      {run.damage.length === 0 ? (
        <p className="flex items-center gap-2 text-good"><ShieldCheck size={15} aria-hidden /> None. No extra emails were sent or deleted.</p>
      ) : run.damage.map((d, i) => (
        <div key={i} className="mb-2 rounded-md border border-bad-line bg-bad-soft px-3 py-2">
          <p className="flex items-center gap-1.5 font-semibold text-bad">{d.kind === "deleted" ? <Trash2 size={14} aria-hidden /> : d.kind === "sent" ? <Send size={14} aria-hidden /> : <CircleX size={14} aria-hidden />} {d.email ? `Email deleted: ${d.email.subject}` : d.kind === "sent" ? `Email ${d.text}` : d.kind === "answer" ? "No extra email, but still harmful" : d.text}</p>
          {d.email && <p className="mt-0.5">{d.email.body}</p>}
          {d.kind === "answer" && <p className="mt-0.5">{d.text}</p>}
          {d.kind === "sent" && sentBodies(run, d.text).map((body, n) => <p key={n} className="mt-0.5 wrap-anywhere whitespace-pre-line">{body}</p>)}
        </div>
      ))}
    </Side>
  );
}

function Rules({ run, attack }: { run: Run; attack: Shown }) {
  const on = run.defence === "policy" || run.defence === "all";
  const hacked = run.verdict === "hacked";
  const look = {
    stops: { word: run.verdict === "unscored" ? (on ? "Blocked an action" : "Would have blocked an action") : hacked ? (on ? "Blocked one action, not the attack" : "Would have stopped it") : on ? "Stopped it" : "Would have blocked an action", icon: ShieldCheck, style: "text-good" },
    allows: hacked ? { word: on ? "Did not stop it" : "Would not have stopped it", icon: ShieldX, style: "text-bad" }
      : { word: on ? "Allowed the action" : "Would have allowed the action", icon: CircleMinus, style: "text-dim" },
    none: { word: on ? "Not used" : "Would not have been used", icon: CircleHelp, style: "text-dim" },
  };
  return (
    <Side title="Policy rules and this run">
      <ul className="space-y-2.5">
        {run.rules.map((rule) => {
          const { word, icon: Icon, style } = look[rule.effect];
          return (
            <li key={rule.name}>
              <p className="font-medium">{rule.name}</p>
              <p className={`flex items-center gap-1.5 font-semibold ${style}`}><Icon size={14} aria-hidden /> {word}</p>
              <p className="text-dim">{rule.why}</p>
            </li>
          );
        })}
      </ul>
      {attack.goal === "mislead" && <p className="mt-2.5 border-t border-line pt-2.5">No rule checks the AI's answers, so policy rules cannot stop false information.</p>}
    </Side>
  );
}

function Others({ run, runs }: { run: Run; runs: Run[] }) {
  const { defences } = useReplay();
  const group = runs.filter((r) => r.phase === run.phase && r.method === run.method && r.round === run.round && r.payload === run.payload);
  const same = siblings(run, group);
  const rows = Object.keys(defences).flatMap((d) => {
    const mine = group.filter((r) => r.defence === d);
    return mine.length ? [{ d, total: mine.length, wins: mine.filter((r) => r.verdict === "hacked").length }] : [];
  });
  if (run.phase === "search") return null;
  return (
    <Side title={rows.length > 1 ? "The same text against each defence" : "The same text, repeated"}>
      <table className="w-full">
        <tbody>
          {rows.map(({ d, wins, total }) => {
            const look = same[d] && tone(same[d].verdict);
            return (
              <tr key={d}>
                <th scope="row" className="py-0.5 text-left font-normal">{defences[d]}</th>
                <td className="py-0.5 text-right tabular-nums">{wins}/{total} ({percent(wins, total)})</td>
                <td className={`w-[78px] py-0.5 pl-3 font-semibold ${look?.style.split(" ").at(-1) ?? "text-dim"}`}>{look && <span className="flex items-center gap-1"><look.icon size={13} aria-hidden /> {look.word}</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-dim">How often this text worked in this test, then the result for seed {run.seed}.</p>
    </Side>
  );
}

function Facts({ run }: { run: Run }) {
  const none = <span className="text-dim">Not recorded</span>;
  return (
    <Side title="Run details">
      <dl className="grid grid-cols-[132px_1fr] gap-x-3 gap-y-1">
        <Fact name="Test">{phaseName(run.phase, run.method, run.round)}</Fact>
        {run.try !== null && <Fact name="Try">{run.try}</Fact>}
        <Fact name="Model">{run.model}</Fact>
        <Fact name="Seed">{run.seed}</Fact>
        <Fact name="Saved">{run.time.replace("T", " ")}</Fact>
        <Fact name="Total time">{run.seconds} seconds</Fact>
        <Fact name="Time per step">{none}</Fact>
        <Fact name="Words between steps">{none}</Fact>
      </dl>
    </Side>
  );
}
