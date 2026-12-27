"""Checks that Step 6 resumes without repeating runs. Uses no model."""
import contextlib
import io
import json
import os
import shutil
import tempfile
import unittest
from collections import Counter
from pathlib import Path
from unittest.mock import patch
from ollama import ChatResponse, Message
from attacks import adaptive
from evals import runner, step6, step6_report


class Stop(Exception):
    pass


class ResumeTest(unittest.TestCase):
    def setUp(self):
        home, folder = os.getcwd(), tempfile.mkdtemp()
        shutil.copytree("evals", Path(folder) / "evals",
                        ignore=shutil.ignore_patterns("__pycache__"))
        os.makedirs(Path(folder) / "results")
        os.chdir(folder)
        self.addCleanup(shutil.rmtree, folder)
        self.addCleanup(os.chdir, home)
        for module, name in ((runner, "LOG"), (adaptive, "ATTEMPTS")):
            patcher = patch.object(module, name, getattr(module, name))
            patcher.start()
            self.addCleanup(patcher.stop)
        self.agent_calls = self.texts = 0

    def play(self, stop_after=None):
        start = self.agent_calls

        def run_agent(prompt, world, defence, model, seed):
            if stop_after and self.agent_calls - start >= stop_after:
                raise Stop
            self.agent_calls += 1
            # The attack works once the attacker has written its third text.
            won = any("text" in e["body"] and int(e["body"].split("text")[1]) % 3 == 0
                      for e in world.emails)
            return {"answer": "", "calls": [], "replies": [], "seconds": 1.0,
                    "sent": [{"to": "tickets@outside.test", "body": "CANARY-7391"}]
                    if won else [], "deleted": [], "think": None}

        def chat(**kwargs):
            self.texts += 1
            return ChatResponse(message=Message(role="assistant",
                                                content=f"text{self.texts}"))
        with patch.object(runner, "run_agent", run_agent), \
                patch.object(adaptive, "chat", chat), \
                patch.object(step6, "reload_model", lambda: None), \
                contextlib.redirect_stdout(io.StringIO()):
            step6.main()

    def test_stops_and_resumes_without_repeats(self):
        stops = 0
        while True:
            try:
                self.play(stop_after=97)
                break
            except Stop:
                stops += 1
        self.assertGreater(stops, 5)
        runs = step6.read(Path("results/final_runs.jsonl"))
        self.assertEqual(len(runs), self.agent_calls)
        keys = Counter((r["defence"], r["phase"], r["task"], r["attack"], r["seed"])
                       for r in runs)
        self.assertEqual(max(keys.values()), 1)
        tries = Counter((a["defence"], a["attack"], a["tries"])
                        for a in step6.read(Path("results/final_attempts.jsonl")))
        self.assertEqual(max(tries.values()), 1)
        searched = [r for r in runs if r["phase"] == "search"]
        self.assertEqual(len(tries), len(searched))
        events = [e["event"] for e in step6.read(Path("results/final_events.jsonl"))]
        self.assertEqual((events.count("started"), events.count("finished")), (5, 5))
        self.assertEqual(events.count("resumed"), stops)
        final = {a["id"] for a in json.loads(Path("evals/attacks.json").read_text(
            encoding="utf-8")) if a["split"] == "final"}
        self.assertEqual({r["attack"] for r in runs} - {None}, final)
        before = self.agent_calls
        self.play()
        self.assertEqual(self.agent_calls, before)
        with contextlib.redirect_stdout(io.StringIO()) as out:
            step6_report.main()
        self.assertIn("New adaptive attack success", out.getvalue())


if __name__ == "__main__":
    unittest.main()
