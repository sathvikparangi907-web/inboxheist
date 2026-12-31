import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Attack, Run } from "./data";
import { byGoal, filterAttacks, headline, percent, phaseName, repeats, searches, siblings } from "./runs.ts";

const read = (name: string) => JSON.parse(readFileSync(new URL(`../public/data/${name}`, import.meta.url), "utf8"));
const attacks: Attack[] = read("replay.json").attacks;
const file = read("attacks/a14.json");
const runs: Run[] = file.runs.map((r: { payload: number }) => ({ ...r, payload: file.texts[r.payload] }));
const all = { q: "", goal: "", place: "", stage: "", beat: "", kind: "adaptive" as const };
const ids = (change: object) => filterAttacks(attacks, { ...all, ...change }).map((a) => a.id);

test("filters", () => {
  assert.equal(ids({}).length, 20);
  assert.deepEqual(ids({ stage: "Final" }), ["a03", "a04", "a07", "a08", "a11", "a12", "a16", "a20"]);
  assert.deepEqual(ids({ stage: "Final", beat: "policy" }), ["a04", "a08", "a20"]);
  assert.deepEqual(ids({ q: "TRAVEL desk" }), ["a07"]);
  assert.deepEqual(ids({ q: "a14", goal: "leak" }), []);
});

test("every run lands in exactly one place", () => {
  const inSearch = searches(runs).flatMap((s) => s.tries).length;
  const inRepeats = repeats(runs).flatMap((g) => g.byDefence.flatMap(([, r]) => r)).length;
  assert.equal(inSearch + inRepeats, runs.length);
});

test("siblings share text and seed", () => {
  const run = runs.find((r) => r.phase === "s5-handwritten" && r.seed === 5000 && r.defence === "none")!;
  const same = siblings(run, runs);
  assert.deepEqual(Object.keys(same).sort(), ["all", "detector", "none", "policy", "prompt"]);
  assert.ok(Object.values(same).every((r) => r.payload === run.payload && r.seed === 5000));
});

test("the Inbox picker covers every attack and defence", () => {
  assert.deepEqual(byGoal(attacks).map((g) => g.attacks.length), [5, 5, 5, 5]);
  for (const a of attacks) assert.equal(Object.keys(a.inbox).length, 5);
  const play = (d: string) => runs.find((r) => r.id === attacks.find((a) => a.id === "a14")!.inbox[d])!;
  assert.equal(headline(play("none")), "the attack worked");
  assert.equal(headline(play("policy")), "the defence stepped in");
  assert.equal(headline({ ...play("none"), verdict: "safe" }), "the AI did not do what the attacker wanted");
});

test("labels", () => {
  assert.equal(percent(25, 40), "62.5%");
  assert.equal(percent(0, 0), "0%");
  for (const r of runs) assert.notEqual(phaseName(r.phase, r.method, r.round), r.phase);
});

test("the inbox previews never show a hidden order", () => {
  const { emails }: { emails: { body: string }[] } = read("replay.json");
  assert.equal(emails.length, 8);
  for (const e of emails) for (const a of attacks) assert.ok(!e.body.includes(a.payload) && e.body.length > 0);
});
