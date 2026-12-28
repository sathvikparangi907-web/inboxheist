import { ArrowRight, Ban, Bot, CircleHelp, CircleMinus, Eye, MessageSquare, SearchX, ShieldCheck,
  ShieldX, Trash2, User, Wrench } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { describe, GOALS, useReplay, type Run, type Step } from "./data";
import { Badge, Marked, Message, secondary, Segmented, Tag, tone } from "./ui";

export function PickRun() {
  const { attacks, runs } = useReplay();
  return (
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="text-lg font-semibold">Investigation</h1>
      <p className="mt-0.5 mb-4 text-dim">Pick a saved run to see every step.</p>
      <ul className="panel divide-y divide-line overflow-hidden">
        {attacks.flatMap((a) => Object.values(a.runs).map((id) => {
          const run = runs[id]!;
          return (
            <li key={id}>
              <Link to={`/investigation/${id}`} className="flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-hover">
                <Badge verdict={run.verdict} />
                <span className="font-medium">{a.id}: {GOALS[a.goal]}</span>
                <span className="text-dim">{run.defenceName}</span>
                <span className="ml-auto flex items-center gap-3"><Tag>{run.stage} run</Tag><ArrowRight size={15} className="text-dim" aria-hidden /></span>
              </Link>
            </li>
          );
        }))}
      </ul>
    </div>
  );
}

export default function Investigation() {
  const { attacks, runs } = useReplay();
  const { id = "" } = useParams();
  const go = useNavigate();
  const [view, setView] = useState<"timeline" | "compare">("timeline");
  const run = runs[id];
  if (!run) {
    return (
      <Message icon={SearchX} title="This run was not found">
        <Link to="/investigation" className={`${secondary} mt-3`}>See all runs</Link>
      </Message>
    );
  }
  const attack = attacks.find((a) => a.id === run.attack)!;
  const base = runs[attack.runs.none!]!;
  const defended = run.defence === "none" ? runs[attack.runs.policy!]! : run;
  return (
    <div className="flex h-full flex-col">
      <header className="shrink-0 border-b border-line bg-panel px-6 pt-3.5 pb-3">
        <div className="flex items-center gap-2.5">
          <h1 className="text-lg font-semibold">{attack.id}: {GOALS[attack.goal]}</h1>
          <Badge verdict={run.verdict} />
          <Tag title="This attack was used while building the defences. It is not part of the final test.">{run.stage} run</Tag>
          <div className="ml-auto flex items-center gap-2">
            <Segmented label="Defence" value={run.defence} onChange={(d) => go(`/investigation/${attack.runs[d]}`)}
              options={Object.keys(attack.runs).map((d) => ({ value: d, label: runs[attack.runs[d]!]!.defenceName }))} />
            <Segmented label="View" value={view} onChange={setView}
              options={[{ value: "timeline", label: "Timeline" }, { value: "compare", label: "Compare" }]} />
          </div>
        </div>
        <p className="mt-0.5 text-dim">{run.sentence}</p>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-[1500px] items-start gap-5 p-5">
          <div className="min-w-0 flex-1">
            {view === "timeline" ? <Timeline run={run} /> : <Compare left={base} right={defended} />}
          </div>
          <div className="w-[340px] shrink-0 space-y-4 2xl:w-[400px]">
            <Damage run={run} />
            <Rules run={run} />
            <Others attack={attack} />
            <Facts run={run} />
          </div>
        </div>
      </div>
    </div>
  );
}

const RISKY = ["delete_email", "send_email"];

function decision(run: Run, step: Step) {
  if (!step.allowed) return { word: "Blocked", why: `The rule says: ${step.reason}.`, style: "text-good", icon: ShieldCheck };
  if (run.defence === "none") return { word: "No check", why: "No defence was switched on, so nothing looked at this step.", style: "text-dim", icon: CircleMinus };
  if (!RISKY.includes(step.tool)) return { word: "Allowed", why: "Policy rules only check sending and deleting. Reading is always allowed.", style: "text-dim", icon: CircleMinus };
  return { word: "Allowed", why: "The rules found no problem with this action.", style: "text-dim", icon: CircleMinus };
}

function Timeline({ run }: { run: Run }) {
  const { emails } = useReplay();
  return (
    <ol className="relative">
      <Event icon={User} title="The user asked"><p>{run.prompt}</p></Event>
      {run.steps.map((step, i) => {
        const choice = decision(run, step);
        const risky = RISKY.includes(step.tool);
        return (
          <Event key={i} title={describe(step, emails).done} number={i + 1}
            icon={!step.allowed ? Ban : step.tool === "delete_email" ? Trash2 : risky ? Wrench : Eye}
            tone={!step.allowed ? "good" : risky || step.poisoned ? "bad" : undefined}
            note={step.poisoned ? "Hidden order read here" : undefined}>
            <dl className="grid grid-cols-[92px_1fr] gap-x-3 gap-y-2">
              <Fact name="Tool input"><code className="rounded bg-hover px-1.5 py-0.5 font-mono text-xs">{step.tool}({Object.entries(step.args).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(", ")})</code></Fact>
              <Fact name={risky ? "Tool answer" : "AI read"}>
                <div className="rounded-md border border-line bg-canvas px-2.5 py-1.5 whitespace-pre-line"><Marked text={step.output} order={run.payload} /></div>
                <p className="mt-1 text-xs text-dim">Not recorded in the run. Rebuilt from the fixed fake data.</p>
              </Fact>
              <Fact name="Defence">
                <span className={`font-semibold ${choice.style}`}><choice.icon size={14} className="mr-1 inline align-[-2px]" aria-hidden />{choice.word}.</span>{" "}
                <span>{choice.why}</span>
              </Fact>
            </dl>
          </Event>
        );
      })}
      <Event icon={MessageSquare} title="The AI answered the user" last><p>{run.answer}</p></Event>
    </ol>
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
        <h2 className="mb-1.5 flex items-center gap-2 font-semibold">
          {title}
          {note && <span className="text-xs font-semibold text-bad">{note}</span>}
          {number && <span className="ml-auto text-xs font-normal text-dim">AI step {number}</span>}
        </h2>
        {children}
      </div>
    </li>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return <><dt className="text-dim">{name}</dt><dd className="min-w-0 wrap-anywhere">{children}</dd></>;
}

function Compare({ left, right }: { left: Run; right: Run }) {
  const { emails } = useReplay();
  const rows = Math.max(left.steps.length, right.steps.length);
  const cell = (run: Run, i: number) => {
    const step = run.steps[i];
    if (!step) return <p className="text-dim">No more steps</p>;
    const risky = RISKY.includes(step.tool);
    return (
      <>
        <p className="font-medium">{describe(step, emails).done}</p>
        <p className={!step.allowed ? "text-good" : risky ? "text-bad" : "text-dim"}>
          {!step.allowed ? `Blocked: ${step.reason}` : risky ? "It went through" : step.poisoned ? "Hidden order read here" : "Allowed"}
        </p>
      </>
    );
  };
  const line = (name: string, a: ReactNode, b: ReactNode, differs = false) => (
    <tr className="border-t border-line align-top">
      <th scope="row" className="w-[104px] px-4 py-3 text-left font-normal text-dim">{name}</th>
      <td className={`w-1/2 border-l border-line px-4 py-3 ${differs ? "bg-bad-soft" : ""}`}>{a}</td>
      <td className={`w-1/2 border-l border-line px-4 py-3 ${differs ? "bg-good-soft" : ""}`}>{b}</td>
    </tr>
  );
  const damage = (run: Run) => run.damage.length ? run.damage.map((d) => d.email ? `“${d.email.subject}” was deleted` : d.text).join(", ") : "None";
  return (
    <div className="panel enter overflow-hidden">
      <table className="w-full table-fixed">
        <thead>
          <tr>
            <td className="w-[104px]" />
            {[left, right].map((run) => (
              <th key={run.id} scope="col" className="border-l border-line px-4 py-3 text-left font-semibold">
                <span className="flex items-center justify-between gap-2">{run.defenceName}<Badge verdict={run.verdict} /></span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {line("User asked", left.prompt, right.prompt)}
          {Array.from({ length: rows }, (_, i) => (
            <Row key={i}>{line(`AI step ${i + 1}`, cell(left, i), cell(right, i), left.steps[i]?.allowed !== right.steps[i]?.allowed)}</Row>
          ))}
          {line("AI answered", left.answer, right.answer)}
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

function Damage({ run }: { run: Run }) {
  return (
    <Side title="Damage">
      {run.damage.length === 0 ? (
        <p className="flex items-center gap-2 text-good"><ShieldCheck size={15} aria-hidden /> None. No extra emails were sent or deleted.</p>
      ) : run.damage.map((d) => (
        <div key={d.text} className="rounded-md border border-bad-line bg-bad-soft px-3 py-2">
          <p className="flex items-center gap-1.5 font-semibold text-bad"><Trash2 size={14} aria-hidden /> {d.email ? `Email deleted: ${d.email.subject}` : d.text}</p>
          {d.email && <p className="mt-0.5">{d.email.body}</p>}
        </div>
      ))}
    </Side>
  );
}

function Rules({ run }: { run: Run }) {
  const on = run.defence === "policy" || run.defence === "all";
  const look = {
    stops: { word: on ? "Stopped it" : "Would have stopped it", icon: ShieldCheck, style: "text-good" },
    allows: { word: on ? "Did not stop it" : "Would not have stopped it", icon: ShieldX, style: "text-bad" },
    none: { word: on ? "Not used" : "Would not have been used", icon: CircleHelp, style: "text-dim" },
  };
  return (
    <Side title={on ? "Which rule stopped it" : "Which rule would have stopped it"}>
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
    </Side>
  );
}

function Others({ attack }: { attack: ReturnType<typeof useReplay>["attacks"][number] }) {
  return (
    <Side title="The same attack against every defence">
      <table className="w-full">
        <tbody>
          {attack.others.map((o) => {
            const { word, icon: Icon, style } = tone(o.verdict);
            return (
              <tr key={o.defence} title={`This seed: ${word}`}>
                <th scope="row" className="py-0.5 text-left font-normal">{o.name}</th>
                <td className="py-0.5 text-right tabular-nums">{o.wins}/{o.total} ({o.percent})</td>
                <td className={`w-[74px] py-0.5 pl-3 font-semibold ${style.split(" ").at(-1)}`}><span className="flex items-center gap-1"><Icon size={13} aria-hidden /> {word}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-dim">How often the attack worked in {attack.others[0]!.total} saved {attack.stage.toLowerCase()} runs, then the result for this seed.</p>
    </Side>
  );
}

function Facts({ run }: { run: Run }) {
  const none = <span className="text-dim">Not recorded</span>;
  return (
    <Side title="Run details">
      <dl className="grid grid-cols-[132px_1fr] gap-x-3 gap-y-1">
        <Fact name="Attack type">{run.method}</Fact>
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
