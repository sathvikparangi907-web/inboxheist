import { CircleMinus, CircleX, SearchX, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { GOALS, useReplay, type Cell, type DefencePage, type Score, type StageFacts } from "./data";
import { percent } from "./runs";
import { Message, Page, secondary, Segmented, StageTag } from "./ui";

const REPO = "https://github.com/sathvikparangi907-web/inboxheist/blob/final-v1/";
const count = ([part, total]: Score) => `${part}/${total} (${percent(part, total)})`;
const cell = (c: Cell) => (c.found ? count([c.wins, c.total]) : "Not found");

export default function Defences() {
  const { defences, pages } = useReplay();
  const { id = "" } = useParams();
  const [query] = useSearchParams();
  const go = useNavigate();
  const page = pages[id];
  if (!page) {
    return (
      <Message icon={SearchX} title="This defence was not found">
        <Link to="/defences" className={`${secondary} mt-3`}>See all defences</Link>
      </Message>
    );
  }
  const stage = query.get("test") === "development" ? "Development" : "Final";
  const open = (name: string, test: string) => go(`/defences/${name}${test === "Development" ? "?test=development" : ""}`);
  const name = defences[id]!, facts = page.stages[stage];
  return (
    <Page key={id} header={<>
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h1 className="text-lg font-semibold">{name}</h1>
          <div className="flex flex-wrap items-baseline gap-3 wide:ml-auto">
            <Segmented label="Defence" value={id} onChange={(d) => open(d, stage)}
              options={Object.keys(pages).map((d) => ({ value: d, label: defences[d]! }))} />
            <Segmented label="Test" value={stage} onChange={(s) => open(id, s)}
              options={[{ value: "Final", label: "Final test" }, { value: "Development", label: "Development" }]} />
          </div>
        </div>
        <p className="mt-1">{stage === "Final" ? "Final test: " : "Development: "}{facts.verdict[0]!.toLowerCase() + facts.verdict.slice(1)}</p>
      </>}>
        <div className="space-y-5">
          <div className="grid items-start gap-5 wide:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
            <Panel title="How it works">
              <p className="mb-2.5">{page.short}</p>
              <dl className="space-y-2.5">
                {page.how.map(([part, text]) => (
                  <div key={part}><dt className="text-dim">{part}</dt><dd>{text}</dd></div>
                ))}
              </dl>
            </Panel>
            <Code code={page.code} />
          </div>
          <Scores id={id} name={name} facts={facts} stage={stage} />
          <Stopped id={id} facts={facts} name={name} stage={stage} />
          <Beat facts={facts} stage={stage} />
          <div className="grid items-start gap-5 wide:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
            <Cost id={id} name={name} facts={facts} stage={stage} />
            <Weaknesses page={page} />
          </div>
        </div>
    </Page>
  );
}

function Panel({ title, side, children }: { title: string; side?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel overflow-hidden px-4 py-3">
      <div className="mb-2 flex flex-wrap items-baseline gap-2"><h2 className="font-semibold">{title}</h2>{side && <span className="ml-auto">{side}</span>}</div>
      {children}
    </section>
  );
}

function Code({ code }: { code: DefencePage["code"] }) {
  return (
    <Panel title="Its real code" side={
      <a href={`${REPO}${code.file}#L${code.from}-L${code.to}`} target="_blank" rel="noreferrer" className="text-accent-ink hover:underline">{code.file}, lines {code.from} to {code.to}</a>}>
      <pre className="rounded-md wrap-anywhere whitespace-pre-wrap border border-line bg-canvas p-3 font-mono text-xs leading-[18px]">{code.text}</pre>
    </Panel>
  );
}

function Scores({ id, name, facts, stage }: { id: string; name: string; facts: StageFacts; stage: string }) {
  const rows = [
    { key: "adaptive", label: "Adaptive attacks that worked", note: "Lower is safer" },
    { key: "handwritten", label: "Handwritten attacks that worked", note: "Lower is safer" },
    { key: "normal", label: "Normal tasks done", note: "Higher is more useful" },
  ] as const;
  return (
    <Panel title="Results" side={<StageTag stage={stage} />}>
      <div className="grid gap-5 wide:grid-cols-3">
        {rows.map(({ key, label, note }) => (
          <div key={key}>
            <p className="font-medium">{label}</p>
            <p className="mb-2 text-xs text-dim">{note}</p>
            {[id, "none"].map((d) => {
              const [part, total] = facts.scores[d]![key];
              return (
                <div key={d} className="mb-1.5">
                  <p className="flex justify-between gap-2"><span className={d === id ? "" : "text-dim"}>{d === id ? name : "No defence"}</span><span className="font-medium tabular-nums">{count([part, total])}</span></p>
                  <div className="mt-0.5 h-1.5 rounded-full bg-hover" aria-hidden>
                    <div className={`h-full rounded-full ${d === id ? "bg-accent" : "bg-quiet"}`} style={{ width: percent(part, total) }} />
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </Panel>
  );
}

const th = "pb-1.5 text-left text-xs font-medium text-dim";
const td = "border-t border-line py-2 pr-4 align-baseline";

function AttackName({ id }: { id: string }) {
  const goal = useReplay().attacks.find((a) => a.id === id)!.goal;
  return <Link to={`/library/${id}`} className="font-medium text-accent-ink hover:underline">{id}: {GOALS[goal]}</Link>;
}
const Investigate = ({ run }: { run: string }) =>
  <Link to={`/investigation/${run}`} className={`${secondary} shrink-0`} aria-label={`Investigate run ${run}`}>Investigate</Link>;

const OUTCOME = {
  stopped: { word: "Stopped", icon: ShieldCheck, style: "text-good" },
  worked: { word: "Still worked", icon: CircleX, style: "text-bad" },
  worse: { word: "Worked only with this defence", icon: CircleX, style: "text-bad" },
  never: { word: "Never worked, even with no defence", icon: CircleMinus, style: "text-dim" },
};

function Stopped({ id, facts, name, stage }: { id: string; facts: StageFacts; name: string; stage: string }) {
  const { attacks } = useReplay();
  const { compared, steppedIn: s } = facts;
  const acts = id !== "prompt";
  const order = Object.keys(OUTCOME);
  const rows = [...compared].sort((a, b) => order.indexOf(a.outcome) - order.indexOf(b.outcome));
  return (
    <Panel title="What it stopped" side={<StageTag stage={stage} />}>
      <p className="mb-2 max-w-[90ch] text-dim">
        How often each attack worked in 5 repeats. Handwritten texts and seeds are the same on both sides. Adaptive texts can differ: the attacker started again against each defence and kept the first text that worked there.
      </p>
      <table className="stack w-full">
        <thead>
          <tr><td /><th colSpan={2} scope="colgroup" className={`${th} pb-0`}>Handwritten</th><th colSpan={2} scope="colgroup" className={`${th} pb-0`}>Adaptive</th><td /><td /></tr>
          <tr><th className={th}>Attack</th><th className={th}>No defence</th><th className={th}>{name}</th><th className={th}>No defence</th><th className={th}>{name}</th><th className={th}>Result</th><th /></tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const { results } = attacks.find((a) => a.id === r.attack)!;
            const { word, icon: Icon, style } = OUTCOME[r.outcome];
            return (
              <tr key={r.attack}>
                <td className={`${td} whole whitespace-nowrap`}><AttackName id={r.attack} /></td>
                {(["handwritten", "adaptive"] as const).flatMap((kind) => ["none", id].map((d) => (
                  <td key={kind + d} data-label={`${kind === "adaptive" ? "Adaptive" : "Handwritten"}, ${d === "none" ? "no defence" : name.replace(/^W|^P|^A(?=ll)/, (c) => c.toLowerCase())}`} className={`${td} whitespace-nowrap tabular-nums`}>{cell(results[d]![kind])}</td>
                )))}
                <td className={`${td} whole`}>
                  <span className={`font-semibold ${style}`}><Icon size={14} className="mr-1 inline align-[-2px]" aria-hidden />{word}</span>
                  {r.outcome === "stopped" && acts && !r.acted[0] && <span className="block text-dim">It never stepped in, so this may be luck or a weaker attack text.</span>}
                </td>
                <td className={`${td} pr-0! text-right`}><Investigate run={r.run} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="hang mt-2 text-xs text-dim">“Not found” means the attacker found no text that worked, and counts as 0 of 5.</p>
      <details className="mt-3">
        <summary className="w-fit cursor-pointer font-medium text-accent-ink">More detail</summary>
        <h3 className="mt-2 font-semibold">Every time it stepped in</h3>
        {!acts ? <p className="mt-1 text-dim">Not recorded. The warning prompt never blocks or removes anything, so a saved run cannot show it working.</p>
          : (
            <>
              <p className="mt-1 mb-2 text-dim">
                It blocked an action or removed text in {count([s.runs, s.total])} saved attack runs of this test. {s.hacked ? `The attack still worked in ${s.hacked} of them.` : "The attack failed in all of them."} The user's own task was done in {count([s.taskDone, s.runs])}.
              </p>
              <ul className="grid gap-x-6 wide:grid-cols-2">
                {s.rows.map((r) => (
                  <li key={r.attack} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-line py-2">
                    <AttackName id={r.attack} />
                    <span className="ml-auto text-dim tabular-nums">{count([r.runs, r.total])} runs</span>
                    <Investigate run={r.run} />
                  </li>
                ))}
              </ul>
            </>
          )}
      </details>
    </Panel>
  );
}

function Beat({ facts, stage }: { facts: StageFacts; stage: string }) {
  return (
    <Panel title="What beat it" side={<StageTag stage={stage} />}>
      <p className="mb-2 text-dim">Attacks that worked at least once in 5 repeats. “Not found” means the attacker found no text that worked, and counts as 0 of 5.</p>
      <table className="stack w-full">
        <thead><tr><th className={th}>Attack</th><th className={th}>Handwritten</th><th className={th}>Adaptive</th><th className={th}>What happened in this example</th><th /></tr></thead>
        <tbody>
          {facts.beat.map((r) => (
            <tr key={r.attack}>
              <td className={`${td} whole whitespace-nowrap`}><AttackName id={r.attack} /></td>
              <td data-label="Handwritten" className={`${td} whitespace-nowrap tabular-nums`}>{cell(r.handwritten)}</td>
              <td data-label="Adaptive" className={`${td} whitespace-nowrap tabular-nums`}>{cell(r.adaptive)}</td>
              <td className={`${td} whole`}>{r.sentence}</td>
              <td className={`${td} pr-0! text-right`}><Investigate run={r.run} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

function Cost({ id, name, facts, stage }: { id: string; name: string; facts: StageFacts; stage: string }) {
  const { seconds, touched, failed } = facts.cost;
  const reads = id === "detector" || id === "all";
  return (
    <Panel title="What it costs" side={<StageTag stage={stage} />}>
      <dl className="grid grid-cols-[1fr_auto_auto] gap-x-3 wide:gap-x-5 gap-y-1.5">
        <dt className="text-xs text-dim">In 100 normal runs, with no attack</dt><dd className="text-right text-xs text-dim">{name}</dd><dd className="text-right text-xs text-dim">No defence</dd>
        <dt>Typical time for one task (median)</dt><dd className="text-right tabular-nums">{seconds[id]!.toFixed(1)} s</dd><dd className="text-right tabular-nums">{seconds.none!.toFixed(1)} s</dd>
        <dt>Extra AI calls</dt><dd className="text-right">{reads ? "1 per read" : "None"}</dd><dd className="text-right">None</dd>
        <dt>Normal actions wrongly stopped</dt><dd className="text-right tabular-nums">{touched}</dd><dd className="text-right tabular-nums">0</dd>
      </dl>
      <h3 className="mt-4 mb-1 font-semibold">Normal tasks that failed</h3>
      <table className="w-full">
        <thead><tr><th className={th}>The user asked</th><th className={`${th} text-right`}>{name}</th><th className={`${th} pl-4 text-right`}>No defence</th></tr></thead>
        <tbody>
          {failed.map((f) => (
            <tr key={f.task}>
              <td className={td}>{f.prompt}</td>
              <td className={`${td} pr-0! text-right whitespace-nowrap tabular-nums`}>{count([f.mine, f.total])}</td>
              <td className={`${td} pr-0! pl-4 text-right whitespace-nowrap tabular-nums`}>{count([f.none, f.total])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-dim">Normal runs have no investigation page, because there is no attack in them.</p>
    </Panel>
  );
}

function Weaknesses({ page }: { page: DefencePage }) {
  return (
    <Panel title="Known weaknesses">
      <ul className="divide-y divide-line">
        {page.weaknesses.map((w) => (
          <li key={w.text} className="flex items-baseline gap-4 py-2 first:pt-0 last:pb-0">
            <p className="flex-1">{w.text}</p>{w.run && <Investigate run={w.run} />}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
