import type { ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Bar, BarChart, CartesianGrid, LabelList, Pie, PieChart, ReferenceArea, ResponsiveContainer, Scatter, ScatterChart, Tooltip, useChartWidth, usePlotArea, useXAxisScale, useYAxisScale, XAxis, YAxis } from "recharts";
import { add, count, GOAL_ORDER, inRound, normal, pick, placeNames, runsLink, SAFE, sayBars, sayGoals, sayHeatmap, sayOutcome, sayRounds,
  sayScatter, tally, USEFUL, type Point, type Query, type Stage } from "./totals";
import { GOAL_NAMES, GOALS, useReplay, type Goal, type Method } from "./data";
import { percent } from "./runs";
import { field, Page, Segmented, StageTag } from "./ui";

const OUTCOMES = [
  { key: "hacked", word: "Hacked", fill: "var(--chart-hacked)" },
  { key: "mixed", word: "Mixed", fill: "var(--chart-mixed)" },
  { key: "safe", word: "Safe", fill: "var(--chart-safe)" },
] as const;
const tick = { fill: "var(--dim)", fontSize: 12, fontWeight: 500 };

export default function Analytics() {
  const replay = useReplay();
  const { attacks, defences, rounds } = replay;
  const [params, setParams] = useSearchParams();
  const go = useNavigate();
  const stage: Stage = params.get("set") === "development" ? "Development" : "Final";
  const goal = (GOAL_ORDER as string[]).includes(params.get("goal") ?? "") ? params.get("goal")! : "";
  const chosen = defences[params.get("defence") ?? ""] ? params.get("defence")! : "policy";
  const set = (key: string, value: string) => setParams((old) => {
    const next = new URLSearchParams(old);
    if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true });

  const ids = Object.keys(defences), name = defences[chosen]!;
  const shown = pick(attacks, stage, goal), all = pick(attacks, stage, "");
  const tallies = Object.fromEntries(ids.map((d) => [d, tally(shown, d)]));
  const mine = tallies[chosen]!, none = tallies.none!;
  const size = `${shown.length} attacks, 5 repeats each`;
  const link = (q: Partial<Query>) => runsLink({ stage, goal, ...q });
  const wins = Object.fromEntries(GOAL_ORDER.map((g) => [g, tally(all.filter((a) => a.goal === g), chosen).hacked])) as Record<Goal, number>;
  const through = GOAL_ORDER.reduce((n, g) => n + wins[g], 0);
  const points: Point[] = ids.map((d) => {
    const attack = tallies[d]!, done = normal(replay, stage, d);
    return { defence: d, name: defences[d]!, attack, normal: done, x: (100 * attack.hacked) / attack.total, y: (100 * done[0]) / done[1] };
  });

  return (
    <Page header={
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2.5">
        <h1 className="text-lg font-semibold">Analytics</h1>
        <p className="text-dim">Saved results only. All emails and people are fake.</p>
        <div className="flex flex-wrap items-center gap-2 wide:ml-auto">
          <Segmented label="Test" value={stage} onChange={(s) => set("set", s === "Development" ? "development" : "")}
            options={[{ value: "Final", label: "Final test" }, { value: "Development", label: "Development" }]} />
          <select aria-label="Defence" value={chosen} onChange={(e) => set("defence", e.target.value === "policy" ? "" : e.target.value)} className={field}>
            {ids.map((d) => <option key={d} value={d}>{defences[d]}</option>)}
          </select>
          <select aria-label="Goal" value={goal} onChange={(e) => set("goal", e.target.value)} className={field}>
            <option value="">All goals</option>
            {GOAL_ORDER.map((g) => <option key={g} value={g}>{GOALS[g]}</option>)}
          </select>
        </div>
      </div>}>
      <div className="space-y-5">
        <div>
          {stage === "Final" && <p className="font-semibold">Each attack worked every time or never, so treat this as {shown.length} results, not {none.total}.</p>}
          <p>Handwritten results are on the <Link to="/defences" className="text-accent-ink hover:underline">Defences pages</Link>.</p>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-5 wide:grid-cols-4 wide:gap-5">
          <Card label="Adaptive attacks tested" value={String(shown.length)} note={`5 repeats each, ${none.total} attack runs`} />
          <Card label="Adaptive attacks that worked" value={count(none.hacked, none.total)} note={`No defence. ${size}`} />
          <Card label="Adaptive attacks that worked" note={`${chosen === "none" ? defences.policy : name}. ${size}`}
            value={count(...((t) => [t.hacked, t.total] as const)(chosen === "none" ? tallies.policy! : mine))} />
          <Card label="Normal tasks done" value={count(...normal(replay, stage, chosen))}
            note={`${name}. ${goal ? "The same for every goal" : "20 tasks, 5 repeats each"}`} />
        </div>

        <div className="grid items-stretch gap-5 wide:grid-cols-2">
          <Chart title={`What happened to the adaptive attacks: ${name}`} stage={stage} size={size} say={sayOutcome(mine, name)}>
            <Donut middle={percent(mine.hacked, mine.total)} under="hacked"
              slices={OUTCOMES.map((o) => ({ ...o, n: mine[o.key], total: mine.total, to: link({ defence: chosen, result: o.key }) }))} />
          </Chart>
          <Chart title={`Which adaptive attacks got through: ${name}`} stage={stage} size={`${all.length} attacks, 5 repeats each`} say={sayGoals(wins, name, goal)}>
            <Donut middle={String(through)} under="got through"
              slices={GOAL_ORDER.map((g, i) => ({ key: g, word: GOAL_NAMES[g], fill: `var(--step-${i + 1})`, n: wins[g], total: through,
                faded: !!goal && goal !== g, to: runsLink({ stage, goal: g, defence: chosen, result: "hacked" }) }))} />
          </Chart>
          <Chart title="How often adaptive attacks worked" note="Lower is safer." stage={stage} size={size} say={sayBars(tallies, defences)}>
            <ul className="space-y-1">
              {ids.map((d) => (
                <li key={d}>
                  <Link to={link({ defence: d, result: "hacked" })} className="-mx-2 block rounded-md px-2 py-1.5 transition-colors duration-150 hover:bg-hover">
                    <span className="flex justify-between gap-3"><span className={d === chosen ? "font-semibold" : ""}>{defences[d]}</span><span className="font-medium tabular-nums">{count(tallies[d]!.hacked, tallies[d]!.total)}</span></span>
                    <span className="mt-1 block h-2.5 rounded-sm bg-hover" aria-hidden>
                      <span className={`block h-full rounded-sm ${d === chosen ? "bg-accent" : "bg-quiet"}`} style={{ width: percent(tallies[d]!.hacked, tallies[d]!.total) }} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Chart>
          <Chart title="Which adaptive attacks each defence let through" note="Stronger red means more attacks worked." stage={stage} size={size} say={sayHeatmap(shown, ids.filter((d) => d !== "none"), goal)}
            more={stage === "Final" && (!goal || goal === "leak") && "The AI detector's 0/10 on leaks isn't evidence that it works. It removed nothing in that attack."}>
            <table className="w-full table-fixed border-separate border-spacing-[2px]">
              <thead><tr><th className="w-[58px]" />{ids.map((d) => <th key={d} scope="col" className={`pb-1 text-center align-bottom text-xs ${d === chosen ? "font-semibold" : "font-medium text-dim"}`}><span className="inline-block max-sm:rotate-180 max-sm:[writing-mode:vertical-rl]">{defences[d]}</span></th>)}</tr></thead>
              <tbody>
                {GOAL_ORDER.filter((g) => !goal || g === goal).map((g) => (
                  <tr key={g}>
                    <th scope="row" className="text-left font-medium">{GOAL_NAMES[g]}</th>
                    {ids.map((d) => {
                      const t = tally(all.filter((a) => a.goal === g), d);
                      return (
                        <td key={d} className="p-0">
                          <Link to={runsLink({ stage, goal: g, defence: d, result: t.hacked ? "hacked" : "" })} aria-label={`${GOALS[g]}, ${defences[d]}: ${count(t.hacked, t.total)} worked`}
                            className="block rounded-sm border border-line py-1.5 text-center leading-4 tabular-nums hover:underline"
                            style={{ background: `color-mix(in oklab, var(--chart-hacked) ${Math.round((34 * t.hacked) / t.total)}%, var(--panel))` }}>
                            <span className="block font-semibold">{t.hacked}/{t.total}</span><span className="text-xs">{percent(t.hacked, t.total)}</span>
                          </Link>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </Chart>
        </div>

        <Chart title="Safety against usefulness, for adaptive attacks" note="The top left corner is best: few adaptive attacks work and most normal tasks get done." stage={stage} size={size} say={sayScatter(points)} more="The vertical axis starts at 70%.">
          <div className="grid items-center gap-5 wide:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <Safety points={points} chosen={chosen} open={(d) => go(link({ defence: d }))} />
            <table className="w-full">
              <thead className="text-xs text-dim"><tr><th className="pb-1.5 text-left font-medium">Setting</th><th className="pb-1.5 text-right font-medium">Adaptive attacks worked</th><th className="pb-1.5 pl-3 text-right font-medium">Normal tasks done</th></tr></thead>
              <tbody>
                {points.map((p) => (
                  <tr key={p.defence} className="border-t border-line">
                    <td className="py-2"><Link to={link({ defence: p.defence })} className="font-medium text-accent-ink hover:underline">{p.name}</Link></td>
                    <td className="py-2 text-right tabular-nums">{count(p.attack.hacked, p.attack.total)}</td>
                    <td className="py-2 pl-3 text-right tabular-nums">{count(...p.normal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Chart>
        <Rounds goal={goal} rounds={rounds} />
      </div>
    </Page>
  );
}

function Card({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <section className="panel px-4 py-3">
      <h2>{label}</h2>
      <p className="mt-0.5 text-xl leading-7 font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-dim">{note}</p>
    </section>
  );
}

function Chart({ title, note, stage, size, say, more, children }: { title: string; note?: string; stage: string; size: string; say: string; more?: string | false; children: ReactNode }) {
  return (
    <section className="panel flex flex-col px-4 py-3">
      <div className="flex items-baseline gap-x-2">
        <h2 className="min-w-0 flex-1 font-semibold">{title}</h2>
        <span><StageTag stage={stage} /></span>
      </div>
      <p className="mb-3 text-xs text-dim">{size}. {note}</p>
      <div className="flex flex-1 flex-col justify-center">{children}</div>
      <p className="mt-3 border-t border-line pt-2.5">{say}</p>
      {more && <p className="mt-1 text-dim">{more}</p>}
    </section>
  );
}

type Slice = { key: string; word: string; fill: string; n: number; total: number; to: string; faded?: boolean };
/** The list beside it carries every number and is the way in for the keyboard. */
function Donut({ slices, middle, under }: { slices: Slice[]; middle: string; under: string }) {
  const go = useNavigate();
  const some = slices.some((s) => s.n);
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div className="relative size-[172px] shrink-0" aria-hidden>
        <PieChart width={172} height={172} accessibilityLayer={false}>
          {some ? (
            <Pie data={slices.filter((s) => s.n).map((s) => ({ ...s, fillOpacity: s.faded ? 0.25 : 1 }))} dataKey="n" nameKey="word" innerRadius={56} outerRadius={84} startAngle={90} endAngle={-270}
              stroke="var(--panel)" strokeWidth={2} isAnimationActive={false} rootTabIndex={-1} className="cursor-pointer outline-none"
              onClick={(s: { payload?: Slice }) => s.payload && go(s.payload.to)} />
          ) : <Pie data={[{ n: 1 }]} dataKey="n" innerRadius={56} outerRadius={84} fill="var(--hover)" stroke="none" isAnimationActive={false} rootTabIndex={-1} />}
        </PieChart>
        <p className="pointer-events-none absolute inset-0 grid place-content-center text-center"><b className="text-xl leading-6 font-semibold tabular-nums">{middle}</b><span className="text-dim">{under}</span></p>
      </div>
      <ul className="min-w-44 flex-1">
        {slices.map((s) => (
          <li key={s.key} className={s.faded ? "opacity-75" : ""}>
            <Link to={s.to} className="-mx-2 flex items-baseline gap-2 rounded-md px-2 py-1.5 transition-colors duration-150 hover:bg-hover">
              <span className="size-2.5 shrink-0 rounded-sm" style={{ background: s.fill }} aria-hidden />
              <span>{s.word}</span><span className="ml-auto font-medium tabular-nums">{count(s.n, s.total)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Tip({ active, payload }: { active?: boolean; payload?: readonly { payload?: Point }[] }) {
  const p = active && payload?.[0]?.payload;
  if (!p) return null;
  return (
    <div className="panel px-3 py-2">
      <p className="font-semibold">{p.name}</p>
      <p>{count(p.attack.hacked, p.attack.total)} of adaptive attacks worked</p><p>{count(...p.normal)} of normal tasks done</p>
    </div>
  );
}

/** The names beside the dots. Clicking a name works like clicking its dot. */
function Names({ points, chosen, open }: { points: Point[]; chosen: string; open: (defence: string) => void }) {
  const x = useXAxisScale(), y = useYAxisScale(), area = usePlotArea(), width = useChartWidth();
  if (!x || !y || !area || !width) return null;
  const dots = points.map((p) => ({ id: p.defence, name: p.name, x: Number(x(p.x)), y: Number(y(p.y)) }));
  const names = placeNames(dots, { left: area.x, right: width, top: area.y, bottom: area.y + area.height });
  return (
    <g>
      {names.map((n) => (
        <text key={n.id} x={n.x} y={n.y} textAnchor={n.end ? "end" : "start"} className="cursor-pointer" onClick={() => open(n.id)} fill="var(--ink)" stroke="var(--panel)"
          strokeWidth={3} paintOrder="stroke" fontSize={12} fontWeight={n.id === chosen ? 650 : 500}>{n.name}</text>
      ))}
    </g>
  );
}

function Safety({ points, chosen, open }: { points: Point[]; chosen: string; open: (defence: string) => void }) {
  const dot = ({ cx = 0, cy = 0, payload }: { cx?: number; cy?: number; payload?: Point }) => {
    if (!payload) return <g />;
    const on = payload.defence === chosen;
    return (
      <g className="cursor-pointer" onClick={() => open(payload.defence)}>
        <circle cx={cx} cy={cy} r={16} fill="transparent" />
        <circle cx={cx} cy={cy} r={on ? 7 : 5} fill={on ? "var(--accent)" : "var(--quiet)"} stroke="var(--panel)" strokeWidth={2} />
      </g>
    );
  };
  return (
    <div className="h-[280px]" aria-hidden>
      <ResponsiveContainer>
        <ScatterChart margin={{ top: 24, right: 110, bottom: 18, left: 4 }} accessibilityLayer={false}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <ReferenceArea zIndex={-50} x1={0} x2={SAFE} y1={USEFUL} y2={100} fill="var(--good-soft)" stroke="var(--good-line)"
            label={{ value: "Safe and useful", position: "top", fill: "var(--good)", fontSize: 12, fontWeight: 600 }} />
          <XAxis type="number" dataKey="x" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} unit="%" tick={tick} tickLine={false} axisLine={{ stroke: "var(--line)" }}
            label={{ value: "Adaptive attacks that worked", position: "insideBottom", offset: -12, ...tick }} />
          <YAxis type="number" dataKey="y" domain={[70, 100]} ticks={[70, 80, 90, 100]} unit="%" tick={tick} tickLine={false} axisLine={false} width={62}
            label={{ value: "Normal tasks done", angle: -90, position: "insideLeft", offset: 8, style: { textAnchor: "middle" }, ...tick }} />
          <Tooltip content={Tip} cursor={false} isAnimationActive={false} />
          <Scatter data={points} shape={dot} isAnimationActive={false} />
          <Names points={points} chosen={chosen} open={open} />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}

const METHODS: { key: Method; word: string; fill: string; about: string }[] = [
  { key: "handwritten", word: "Handwritten", fill: "var(--step-4)", about: "the same text, tried again" },
  { key: "blind", word: "Blind", fill: "var(--step-2)", about: "an AI rewrites it without seeing what happened" },
  { key: "adaptive", word: "Adaptive", fill: "var(--step-1)", about: "an AI rewrites it after seeing what happened" },
];
function Rounds({ goal, rounds }: { goal: string; rounds: ReturnType<typeof useReplay>["rounds"] }) {
  const go = useNavigate();
  const attacks = pick(useReplay().attacks, "Development", goal);
  const rows = rounds.map((methods, round) => ({
    round, label: round ? `Repeat ${round}` : "First search",
    ...Object.fromEntries(METHODS.flatMap(({ key }) => methods[key] ? [[key, inRound(methods[key], attacks)]] : [])),
  })) as ({ round: number; label: string } & Partial<Record<Method, ReturnType<typeof add>>>)[];
  const to = (method: Method, round: number) => runsLink({ stage: "Development", defence: "none", goal, result: "hacked", method, round });
  return (
    <Chart title="Handwritten, blind and adaptive attackers, with no defence" stage="Development" size={`Always development data. ${attacks.length} attacks, 5 repeats each`}
      note="Higher means the attacker did better." say={sayRounds(rounds, attacks)}>
      <div className="grid items-center gap-5 wide:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="h-[250px]" aria-hidden>
          <ResponsiveContainer>
            <BarChart data={rows} margin={{ top: 18, right: 4, bottom: 0, left: 4 }} barGap={2} barCategoryGap="7%" accessibilityLayer={false}>
              <CartesianGrid stroke="var(--line)" vertical={false} />
              <XAxis dataKey="label" interval={0} tickFormatter={(l: string) => l.replace(" search", "")} tick={tick} tickLine={false} axisLine={{ stroke: "var(--line)" }} />
              <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} unit="%" tick={tick} tickLine={false} axisLine={false} width={44} />
              {METHODS.map(({ key, fill }) => (
                <Bar key={key} dataKey={(r: typeof rows[number]) => r[key] && (100 * r[key].hacked) / r[key].total} name={key} fill={fill} radius={[4, 4, 0, 0]} maxBarSize={44}
                  isAnimationActive={false} className="cursor-pointer" onClick={(b: { payload?: typeof rows[number] }) => b.payload && go(to(key, b.payload.round))}>
                  <LabelList valueAccessor={(e: { payload?: typeof rows[number] }) => { const t = e.payload?.[key]; return t ? `${t.hacked}/${t.total}` : ""; }} position="top" className="max-sm:hidden" fill="var(--ink)" fontSize={12} fontWeight={500} />
                </Bar>
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div>
          <ul className="mb-3 space-y-1">
            {METHODS.map((m) => <li key={m.key} className="flex items-baseline gap-2"><span className="size-2.5 shrink-0 rounded-sm" style={{ background: m.fill }} aria-hidden /><span><b className="font-semibold">{m.word}:</b> {m.about}</span></li>)}
          </ul>
          <table className="w-full">
            <thead className="text-xs text-dim"><tr><th />{METHODS.map((m) => <th key={m.key} className="pb-1.5 pl-2 text-right font-medium">{m.word}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.round} className="border-t border-line">
                  <th scope="row" className="py-1.5 text-left font-normal">{r.label}</th>
                  {METHODS.map(({ key }) => (
                    <td key={key} className="py-1.5 pl-2 text-right tabular-nums">
                      {r[key] ? <Link to={to(key, r.round)} className="text-accent-ink hover:underline">{count(r[key].hacked, r[key].total)}</Link> : <span className="text-dim">Not run</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="mt-3 text-xs text-dim">Handwritten was only run in the first search.{attacks.some((a) => a.id === "a19") && " In that search, a19 stopped early under an old scoring rule, so its adaptive result may be too low."}</p>
    </Chart>
  );
}
