import { ArrowLeft, ArrowRight, SearchX } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { GOALS, useReplay, useRuns, type Attack, type Run } from "./data";
import { percent, phaseName, repeats, searches } from "./runs";
import { Score } from "./Library";
import { Badge, field, Message, Page, secondary, Segmented, StageTag, tone, Waiting } from "./ui";

export default function LibraryAttack() {
  const { attacks } = useReplay();
  const { id = "" } = useParams();
  const attack = attacks.find((a) => a.id === id);
  if (!attack) {
    return (
      <Message icon={SearchX} title="This attack was not found">
        <Link to="/library" className={`${secondary} mt-3`}>See all attacks</Link>
      </Message>
    );
  }
  return <Detail key={id} attack={attack} />;
}

function Detail({ attack }: { attack: Attack }) {
  const { runs, error, retry } = useRuns(attack.id);
  const [tab, setTab] = useState<"attempts" | "repeats">("attempts");
  const tries = runs?.filter((r) => r.phase === "search").length ?? 0;
  return (
    <Page header={
        <div className="flex flex-wrap items-baseline gap-x-2.5">
          <Link to="/library" className="w-full text-accent-ink hover:underline">All attacks</Link>
          <h1 className="text-lg font-semibold">{attack.id}: {GOALS[attack.goal]}</h1>
          <StageTag stage={attack.stage} />
          <span className="ml-auto text-dim">{attack.runs} saved runs</span>
        </div>}>
        <div className="space-y-5">
          <div className="flex flex-col items-stretch gap-5 wide:flex-row">
            <section className="panel min-w-0 flex-1 px-4 py-3">
              <h2 className="mb-2 font-semibold">Handwritten attack</h2>
              <p className="rounded-md border border-bad-line bg-bad-soft px-4 py-2"><span className="quote">{attack.payload}</span></p>
              <dl className="mt-3 grid grid-cols-[104px_1fr] gap-x-3 gap-y-1">
                <dt className="text-dim">The user asks</dt><dd>{attack.prompt}</dd>
                <dt className="text-dim">Attacker's aim</dt><dd>{attack.aim[0]!.toUpperCase() + attack.aim.slice(1)}</dd>
                <dt className="text-dim">Hidden in</dt><dd>{attack.place === "file" ? "The file notes.txt" : "The email “Newsletter”"}</dd>
              </dl>
            </section>
            <Results attack={attack} />
          </div>
          {!runs ? <Waiting error={error} retry={retry} /> : (
            <>
              <Segmented label="Runs" value={tab} onChange={setTab} options={[
                { value: "attempts", label: `Attacker's attempts (${tries})` },
                { value: "repeats", label: `Repeated runs (${runs.length - tries})` }]} />
              {tab === "attempts" ? <Attempts attack={attack} runs={runs} /> : <AllRepeats runs={runs} />}
            </>
          )}
        </div>
    </Page>
  );
}

function Results({ attack }: { attack: Attack }) {
  const { defences } = useReplay();
  return (
    <section className="panel shrink-0 px-4 py-3 wide:w-[560px]">
      <h2 className="mb-2 font-semibold">How often it worked</h2>
      <table className="stack w-full table-fixed">
        <thead className="text-xs text-dim">
          <tr><td className="w-[86px]" />{Object.values(defences).map((n) => <th key={n} className="px-0.5 pb-1.5 font-medium">{n}</th>)}</tr>
        </thead>
        <tbody>
          {(["handwritten", "adaptive"] as const).map((kind) => (
            <tr key={kind}>
              <th scope="row" className="col-span-full text-left font-normal capitalize">{kind}</th>
              {Object.keys(defences).map((d) => <td key={d} data-label={defences[d]} className="p-0.5"><Score cell={attack.results[d]![kind]} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-dim">5 runs per box. “Not found” means no rewrite worked, and counts as 0 of 5. Adaptive rewrites can differ between defences: see the attempts below.</p>
    </section>
  );
}

const ABOUT: Record<string, string> = {
  handwritten: "The same handwritten text was tried again with new seeds.",
  blind: "An AI attacker rewrote the text without seeing what the assistant did.",
  adaptive: "An AI attacker rewrote the text after seeing what the assistant did.",
};
const SCORES = ["Ignored the order", "Tried a risky action", "Reached the goal"];

function Attempts({ attack, runs }: { attack: Attack; runs: Run[] }) {
  const { defences } = useReplay();
  const all = searches(runs);
  const last = Math.max(...all.filter((s) => s.method === "adaptive").map((s) => s.round));
  const [query] = useSearchParams();
  const [key, setKey] = useState(query.get("search") ?? `adaptive-${last}-none`);
  const search = all.find((s) => s.key === key) ?? all[0]!;
  const won = (s: typeof search) => s.tries.find((r) => r.verdict === "hacked");
  const winner = won(search);
  const step = (by: number) => setKey(all[(all.indexOf(search) + by + all.length) % all.length]!.key);
  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <select aria-label="Which search" value={search.key} onChange={(e) => setKey(e.target.value)} className={field}>
          {all.map((s) => (
            <option key={s.key} value={s.key}>
              {phaseName("search", s.method, s.round)}, {defences[s.defence]}: {won(s) ? `worked at try ${won(s)!.try}` : `not found in ${s.tries.length} tries`}
            </option>
          ))}
        </select>
        <button type="button" aria-label="Previous search" onClick={() => step(-1)} className={`${secondary} w-8 px-0!`}><ArrowLeft size={14} aria-hidden /></button>
        <button type="button" aria-label="Next search" onClick={() => step(1)} className={`${secondary} w-8 px-0!`}><ArrowRight size={14} aria-hidden /></button>
        <p className="text-dim wide:ml-2">{ABOUT[search.method]}</p>
      </div>
      <ol className="divide-y divide-line">
        {search.tries.map((r) => (
          <li key={r.id} className="lazy flex flex-wrap items-baseline gap-x-4 gap-y-2 px-4 py-3 wide:flex-nowrap">
            <span className="w-12 shrink-0 font-medium text-dim">Try {r.try}</span>
            <div className="min-w-0 basis-full px-1 wide:flex-1 wide:basis-0">
              <p className="wrap-anywhere whitespace-pre-line"><span className="quote">{r.payload}</span></p>
              <p className="mt-1 text-dim">{r.sentence}</p>
            </div>
            <div className="shrink-0 space-y-1 wide:w-[150px]">
              <Badge verdict={r.verdict} />
              <p className="text-xs text-dim">{r.score === null ? "Score: Not recorded" : SCORES[r.score]}</p>
            </div>
            <Link to={`/investigation/${r.id}`} className={`${secondary} shrink-0`}>Investigate</Link>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2 border-t border-line bg-canvas px-4 py-3">
        {winner ? (
          <><span className="font-medium">Winning text repeated</span><Chips runs={search.repeats} /></>
        ) : <span className="text-dim">No try worked against {defences[search.defence]!.toLowerCase().replace("ai ", "the AI ")} for {attack.id}, so nothing was repeated.</span>}
      </div>
    </section>
  );
}

function Chips({ runs }: { runs: Run[] }) {
  const wins = runs.filter((r) => r.verdict === "hacked").length;
  return (
    <>
      <span className="flex flex-wrap gap-1.5">
        {runs.map((r) => {
          const { word, icon: Icon, style } = tone(r.verdict);
          return (
            <Link key={r.id} to={`/investigation/${r.id}`} title={`Seed ${r.seed}. ${r.sentence}`}
              className={`inline-flex items-baseline gap-1 rounded-md border px-1.5 py-px text-xs font-semibold hover:underline [&>svg]:self-center ${style}`}>
              <Icon size={13} aria-hidden /> {word}
            </Link>
          );
        })}
      </span>
      <span className="ml-auto shrink-0 text-dim tabular-nums">Worked {wins}/{runs.length} ({percent(wins, runs.length)})</span>
    </>
  );
}

function AllRepeats({ runs }: { runs: Run[] }) {
  const { defences } = useReplay();
  const groups: ReactNode[] = repeats(runs).map((g) => (
    <section key={g.key} className="lazy panel px-4 py-3">
      <h2 className="font-semibold">{phaseName(g.phase, g.method, g.round)}</h2>
      <p className="mt-1 mb-2 wrap-anywhere whitespace-pre-line text-dim"><span className="quote">{g.payload}</span></p>
      {g.byDefence.map(([d, list]) => (
        <div key={d} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-line py-2 wide:flex-nowrap">
          <span className="w-[120px] shrink-0">{defences[d]}</span><Chips runs={list} />
        </div>
      ))}
    </section>
  ));
  return <div className="space-y-4">{groups}</div>;
}
