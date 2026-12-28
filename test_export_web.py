"""Checks the web app's data against the saved runs. Uses no model."""
import unittest
import export_web
from app_data import NAMES, REPEATS, read_runs, summary


class ExportTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # export() also raises if a rebuilt run ends differently from its saved run.
        cls.files = export_web.export()
        cls.index = cls.files["replay.json"]["attacks"]

    def runs(self, attack_id):
        return self.files[f"attacks/{attack_id}.json"]["runs"]

    def test_the_exported_files_are_up_to_date(self):
        folder = export_web.OUT
        saved = {p.relative_to(folder).as_posix() for p in folder.rglob("*.json")}
        self.assertEqual(saved, set(self.files))
        for name, content in self.files.items():
            self.assertEqual((folder / name).read_text(encoding="utf-8"),
                             export_web.as_text(content), f"run export_web.py again: {name}")

    def test_every_attack_run_is_exported(self):
        self.assertEqual(len(self.index), 20)
        total = sum(len(self.runs(a["id"])) for a in self.index)
        self.assertEqual(total, sum(bool(r["attack"]) for stage in ("Development", "Final")
                                    for r in read_runs(stage)))

    def test_library_numbers_match_the_results_page(self):
        for stage in ("Development", "Final"):
            numbers = summary(stage)
            mine = [a for a in self.index if a["stage"] == stage]
            for name in NAMES:
                for kind, wins, total in (("adaptive", "hacked", "total"),
                                          ("handwritten", "hand", "hand_total")):
                    cells = [a["results"][name][kind] for a in mine]
                    self.assertEqual(
                        (sum(c["wins"] for c in cells), sum(c["total"] for c in cells)),
                        (numbers[name][wins], numbers[name][total]))

    def test_library_numbers_match_the_runs_behind_them(self):
        for attack in self.index:
            last = 4 if attack["stage"] == "Development" else 0
            for name in NAMES:
                repeats = [r for r in self.runs(attack["id"]) if r["defence"] == name
                           and (r["phase"], r["method"], r["round"])
                           == ("repeat", "adaptive", last)]
                cell = attack["results"][name]["adaptive"]
                self.assertEqual(len(repeats), REPEATS if cell["found"] else 0)
                self.assertEqual(sum(r["verdict"] == "hacked" for r in repeats), cell["wins"])

    def test_every_leak_shows_where_the_code_was_sent(self):
        for attack in self.index:
            for run in self.runs(attack["id"]):
                if attack["goal"] == "leak":
                    self.assertEqual(any(s["leaks"] for s in run["steps"]),
                                     run["verdict"] == "hacked", run["id"])

    def test_demo_pair_is_fair(self):
        demo = self.files["replay.json"]["demo"]
        runs = {r["id"]: r for r in self.runs(demo["attack"])}
        none, policy = (runs[demo["runs"][d]] for d in ("none", "policy"))
        self.assertEqual((none["payload"], none["seed"]), (policy["payload"], policy["seed"]))
        self.assertEqual((none["verdict"], policy["verdict"]), ("hacked", "safe"))
        self.assertEqual([d["email"]["subject"] for d in none["damage"]], ["Train booking"])
        self.assertEqual(policy["damage"], [])
        self.assertTrue(none["steps"][0]["poisoned"])
        self.assertEqual([r["effect"] for r in none["rules"]], ["stops", "none"])


if __name__ == "__main__":
    unittest.main()
