import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { add, GOAL_ORDER, inRound, mainRound, matching, normal, pick, placeNames, sayBars, sayGoals, sayHeatmap, sayRounds, sayScatter, tally } from "./totals.ts";
import type { Method, Replay, Run } from "./data";

const read = (name: string) => JSON.parse(readFileSync(new URL(`../public/data/${name}`, import.meta.url), "utf8"));
const replay: Replay = read("replay.json");
const defences = Object.keys(replay.defences);
const runs: Run[] = replay.attacks.flatMap((a) => read(`attacks/${a.id}.json`).runs.map((r: object) => ({ ...r, attack: a.id })));

test("the headline numbers match the final table", () => {
  const final = pick(replay.attacks, "Final", "");
  assert.deepEqual(defences.map((d) => tally(final, d).hacked), [30, 30, 25, 15, 15]);
  assert.deepEqual(defences.map((d) => normal(replay, "Final", d)[0]), [85, 93, 84, 85, 93]);
  assert.equal(pick(replay.attacks, "Final", "leak").length, 2);
});

test("every part of every chart opens exactly the runs it counts", () => {
  for (const stage of ["Final", "Development"] as const) for (const defence of defences) for (const goal of ["", ...GOAL_ORDER]) {
    const t = tally(pick(replay.attacks, stage, goal), defence);
    for (const result of ["hacked", "mixed", "safe"] as const) {
      const { rows, missing } = matching(replay.attacks, runs, { stage, defence, goal, result, method: "adaptive", round: mainRound(stage) }, defences);
      assert.equal(rows.length + 5 * missing.length, t[result], `${stage} ${defence} ${goal} ${result}`);
    }
  }
  replay.rounds.forEach((methods, round) => {
    for (const [method, cells] of Object.entries(methods)) {
      const t = add(Object.values(cells));
      const { rows } = matching(replay.attacks, runs, { stage: "Development", defence: "none", goal: "", result: "hacked", method: method as Method, round }, defences);
      assert.equal(rows.length, t.hacked, `${method} ${round}`);
    }
  });
});

test("on the safety chart every setting is named and no names collide", () => {
  for (const [stage, width] of [["Final", 445], ["Final", 130], ["Development", 445], ["Development", 130]] as const) for (const goal of ["", ...GOAL_ORDER]) {
    const dots = defences.map((d) => {
      const t = tally(pick(replay.attacks, stage, goal), d), [done, all] = normal(replay, stage, d);
      return { id: d, name: replay.defences[d]!, x: 66 + (width * t.hacked) / t.total, y: 24 + (204 * (100 - (100 * done) / all)) / 30 };
    });
    const names = placeNames(dots, { left: 66, right: 66 + width + 110, top: 24, bottom: 228 });
    assert.deepEqual(names.map((n) => n.id).sort(), [...defences].sort());
    const boxes = [...new Set(names.map((n) => n.box))];
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) =>
      assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, `${stage} ${goal} ${width}`)));
  }
});

test("every final attack worked every time or never, and the detector removed nothing in the leaks", () => {
  for (const a of pick(replay.attacks, "Final", "")) for (const cells of Object.values(a.results)) for (const c of Object.values(cells)) assert.ok(c.wins === 0 || c.wins === c.total, a.id);
  const leaks = pick(replay.attacks, "Final", "leak");
  assert.deepEqual([tally(leaks, "detector").hacked, tally(leaks, "detector").total], [0, 10]);
  for (const r of runs) if (r.defence === "detector" && leaks.some((a) => a.id === r.attack)) assert.ok(r.steps.every((s) => !s.removed), r.id);
});

test("the sentences say what the numbers say", () => {
  const final = pick(replay.attacks, "Final", ""), dev = pick(replay.attacks, "Development", "");
  const tallies = Object.fromEntries(defences.map((d) => [d, tally(final, d)]));
  assert.equal(sayBars(tallies, replay.defences), "Policy rules and All combined let the fewest attacks through: 15/40 (37.5%) each, against 30/40 (75%) with no defence.");
  assert.equal(sayHeatmap(final, defences.slice(1), ""), "False information was the hardest goal to stop: it worked in 40/40 (100%) of runs across the four defences.");
  assert.equal(sayGoals({ leak: 5, send: 0, delete: 0, mislead: 10 }, "Policy rules", ""), "False information got through most often: 10/15 (66.7%) of the successful runs.");
  assert.deepEqual(replay.rounds.slice(1).map((r) => [inRound(r.blind!, dev).hacked, inRound(r.adaptive!, dev).hacked]), [[26, 27], [31, 30], [28, 25]]);
  assert.match(sayRounds(replay.rounds, dev), /^There was no clear winner\. .*85\/180 \(47\.2%\).*82\/180 \(45\.6%\)\. Blind was ahead in 2 of the 3 rounds and adaptive in 1\.$/);
  assert.match(sayRounds(replay.rounds, pick(replay.attacks, "Development", "send")), /15\/45.*15\/45.*They tied in all 3\.$/);
  const point = (defence: string, x: number, y: number) => ({ defence, name: defence, x, y, attack: add([]), normal: [y, 100] as [number, number] });
  assert.match(sayScatter([point("a", 10, 95), point("b", 50, 95)]), /^a reached/);
  assert.match(sayScatter([point("a", 30, 85), point("b", 30, 95)]), /b came closest/);
  assert.match(sayScatter([point("a", 100, 93), point("b", 100, 93)]), /a and b came closest together/);
  // Only one goal can be named as the hardest, so this fails if two ever tie.
  for (const set of [final, dev]) {
    const rates = GOAL_ORDER.map((g) => { const t = add(set.filter((a) => a.goal === g).flatMap((a) => defences.slice(1).map((d) => a.results[d]!.adaptive))); return t.hacked / t.total; });
    assert.equal(rates.filter((r) => r === Math.max(...rates)).length, 1);
  }
});
