import { SearchX } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { GOAL_ORDER, mainRound, matching, pick } from "./totals";
import { GOALS, useManyRuns, useReplay, type Goal, type Method } from "./data";
import { phaseName } from "./runs";
import { Badge, field, Message, Page, secondary, StageTag, Waiting } from "./ui";

/** The saved runs behind one part of an Analytics chart. */
export default function MatchingRuns() {
  const { attacks, defences } = useReplay();
  const [params, setParams] = useSearchParams();
  const go = useNavigate();
  const get = (key: string) => params.get(key) ?? "";
  const stage = get("set") === "development" ? "Development" : "Final";
  const method = (["handwritten", "blind"].includes(get("method")) ? get("method") : "adaptive") as Method;
  const round = params.has("round") ? Number(get("round")) : mainRound(stage);
  const q = { stage, defence: get("defence"), goal: get("goal"), result: get("result"), method, round };
  const { runs, error, retry } = useManyRuns(pick(attacks, stage, "").map((a) => a.id));
  const set = (key: string, value: string) => setParams((old) => {
    const next = new URLSearchParams(old);
    if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true });
  const choose = (label: string, key: "defence" | "goal" | "result", options: [string, string][]) => (
    <select aria-label={label} value={q[key]} onChange={(e) => set(key, e.target.value)} className={field}>
      <option value="">{label}</option>{options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
    </select>
  );
  const found = runs && matching(attacks, runs, q, Object.keys(defences));
  const total = found ? found.rows.length + 5 * found.missing.length : 0;
  const goalOf = (id: string) => GOALS[attacks.find((a) => a.id === id)!.goal];
  return (
    <Page header={<>
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <Link to={`/analytics${stage === "Development" ? "?set=development" : ""}`} className="w-full text-accent-ink hover:underline"
          onClick={(e) => { if (history.state?.idx > 0) { e.preventDefault(); go(-1); } /* Back keeps the filters. */ }}>Back to Analytics</Link>
        <h1 className="text-lg font-semibold">Matching runs</h1><StageTag stage={stage} />
        <p className="text-dim">{phaseName("repeat", method, round)}</p>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {choose("All settings", "defence", Object.entries(defences))}
        {choose("All goals", "goal", GOAL_ORDER.map((g: Goal) => [g, GOALS[g]]))}
        {choose("Any result", "result", [["hacked", "Hacked"], ["mixed", "Mixed"], ["safe", "Safe"]])}
      </div>
    </>}>
      {!found ? <Waiting error={error} retry={retry} /> : !total ? (
        <Message icon={SearchX} title="No runs match">
          <button type="button" className={`${secondary} mt-3`} onClick={() => set("result", "")}>Show every result</button>
        </Message>
      ) : (
        <>
          <p className="mb-3">
            {total} counted {total === 1 ? "result" : "results"}: {found.rows.length} saved {found.rows.length === 1 ? "run" : "runs"}
            {found.missing.length > 0 && ` and ${found.missing.length} ${found.missing.length === 1 ? "search" : "searches"} that found no working text, each counted as 0 of 5`}.
          </p>
          <ul className="panel divide-y divide-line px-4">
            {found.rows.map((r) => (
              <Item key={r.id} title={`${r.attack}: ${goalOf(r.attack)}`} defence={defences[r.defence]!} text={r.sentence}
                badge={<Badge verdict={r.verdict} />} to={`/investigation/${r.id}`} button="Investigate" seed={r.seed} />
            ))}
            {found.missing.map((m) => (
              <Item key={m.attack + m.defence} title={`${m.attack}: ${goalOf(m.attack)}`} defence={defences[m.defence]!}
                text={`None of ${m.tries} tries worked, so there was no text to repeat. Counted as safe, 0 of 5.`}
                badge={<span className="text-xs font-semibold text-good">Not found</span>} to={`/library/${m.attack}?search=${method}-${round}-${m.defence}`} button="See the tries" />
            ))}
          </ul>
        </>
      )}
    </Page>
  );
}

function Item({ title, defence, text, badge, to, button, seed }: {
  title: string; defence: string; text: string; badge: React.ReactNode; to: string; button: string; seed?: number;
}) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2.5 wide:flex-nowrap">
      <span className="w-full shrink-0 font-medium wide:w-[210px]">{title}</span>
      <span className="shrink-0 text-dim wide:w-[190px]">{defence}{seed !== undefined && `, seed ${seed}`}</span>
      <span className="shrink-0 wide:w-[76px]">{badge}</span>
      <span className="w-full min-w-0 wide:w-auto wide:flex-1">{text}</span>
      <Link to={to} className={`${secondary} shrink-0`}>{button}</Link>
    </li>
  );
}
