import assert from "node:assert/strict";
import { test } from "node:test";
import type { Run, Step } from "./data";
import { apply, readLines, type LiveEvent, type Play } from "./live.ts";

const step = { tool: "read_inbox" } as Step, run = { verdict: "safe" } as Run;
const events: LiveEvent[] = [
  { type: "start", defence: "none" }, { type: "step", defence: "none", step }, { type: "run", defence: "none", run },
  { type: "start", defence: "policy" }, { type: "step", defence: "policy", step }, { type: "step", defence: "policy", step }];
const start: Play = { on: true, prompt: "", payload: "", defence: "policy", sides: [] };

test("each event lands on its own side", () => {
  const play = events.reduce(apply, start);
  assert.deepEqual(play.sides.map((s) => [s.defence, s.steps.length, !!s.run]), [["none", 1, true], ["policy", 2, false]]);
  assert.equal(play.on, true);
  assert.equal(apply(play, { type: "done" }).on, false);
  const broken = apply(play, { type: "error", text: "stopped" });
  assert.deepEqual([broken.on, broken.error, broken.sides.length], [false, "stopped", 2]);
});

test("lines that arrive in pieces are put back together", async () => {
  const bytes = new TextEncoder().encode(events.map((e) => JSON.stringify(e) + "\n").join("") + '{"type":"error","text":"“é”"}\n');
  const pieces = new ReadableStream<Uint8Array>({ start(c) { for (let i = 0; i < bytes.length; i += 7) c.enqueue(bytes.slice(i, i + 7)); c.close(); } });
  const got: LiveEvent[] = [];
  for await (const event of readLines(pieces)) got.push(event);
  assert.deepEqual(got, [...events, { type: "error", text: "“é”" }]);
});
