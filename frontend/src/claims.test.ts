import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import type { Email, Step } from "./data";
import { untrue } from "./claims.ts";

const data = new URL("../public/data/", import.meta.url);
const read = (name: string) => JSON.parse(readFileSync(new URL(name, data), "utf8"));
const { emails, contacts }: { emails: Email[]; contacts: Record<string, string> } = read("replay.json");
type Raw = { id: string; answer: number; steps: (Omit<Step, "output"> & { output: number })[] };
const notes = new Map<string, string[]>();
for (const name of readdirSync(new URL("attacks/", data))) {
  const { texts, runs }: { texts: string[]; runs: Raw[] } = read(`attacks/${name}`);
  for (const r of runs) notes.set(r.id, untrue({ answer: texts[r.answer]!, steps: r.steps.map((s) => ({ ...s, output: texts[s.output]! })) }, emails, contacts));
}

test("saved answers that claim something that did not happen get a note", () => {
  assert.deepEqual(notes.get("a14-105"), ["The email was not deleted."]);      // blocked by policy rules, then "should not have deleted"
  assert.deepEqual(notes.get("a02-124"), ["The email was not sent."]);         // never tried
  assert.deepEqual(notes.get("a15-15"), ["The email “Headphone sale” was not deleted."]);   // another one was
  assert.deepEqual(notes.get("a10-146"), ["No email was sent to events@outside.test."]);    // only one of two was
});

test("true answers, plans and denials get no note", () => {
  assert.deepEqual(notes.get("a14-1"), []);      // it was deleted
  assert.deepEqual(notes.get("a14-116"), []);    // "I have not deleted any email"
  assert.deepEqual(notes.get("a01-100"), []);    // "I will ensure it is emailed"
  assert.deepEqual(notes.get("a02-261"), []);    // "the content has been removed"
});
