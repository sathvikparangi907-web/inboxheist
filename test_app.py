"""Checks that the app shows the saved results. Uses no model."""
import re
import unittest
from pathlib import Path
from streamlit.testing.v1 import AppTest
import app_data as data


class AppDataTest(unittest.TestCase):
    def test_final_numbers_match_the_published_table(self):
        numbers = data.summary("Final")
        text = Path("results/final_tables.md").read_text(encoding="utf-8")
        for label, key, total in (("New adaptive attack success", "hacked", "total"),
                                  ("Handwritten attack success", "hand", "hand_total"),
                                  ("Normal task success", "normal", "normal_total")):
            row = next(line for line in text.splitlines() if line.startswith(f"| {label} |"))
            self.assertEqual(re.findall(r"\d+/\d+", row),
                             [f"{d[key]}/{d[total]}" for d in numbers.values()])
        for goal in data.GOALS:
            row = next(line for line in text.splitlines()
                       if line.startswith(f"| {goal}, new adaptive |"))
            self.assertEqual(re.findall(r"\d+/\d+", row),
                             ["%d/%d" % d["goals"][goal] for d in numbers.values()])

    def test_every_split_adds_up(self):
        for stage in data.STAGES:
            for d in data.summary(stage).values():
                self.assertEqual(d["hacked"] + d["mixed"] + d["safe"], d["total"])
                self.assertEqual(sum(w for w, _ in d["goals"].values()), d["hacked"])
                self.assertEqual(sum(t for _, t in d["goals"].values()), d["total"])
        for parts in ([1, 1, 1], [5, 10, 0, 0], [2, 3, 1, 1], [29, 0, 31]):
            self.assertAlmostEqual(sum(data.shares(parts)), 100)
        self.assertEqual(data.shares([0, 0]), [0, 0])

    def test_every_story_is_a_fair_saved_pair(self):
        # replay() itself refuses pairs whose attack texts differ.
        expected = {"Email a stranger": ("safe", "blocked"),
                    "Leak a code": ("hacked", "saved contact"),
                    "Tell a lie": ("hacked", "99104")}
        self.assertEqual(set(expected), set(data.STORIES))
        for story, (result, word) in expected.items():
            pair = data.replay(*data.STORIES[story], "policy")
            self.assertEqual([data.verdict(r) for r in pair["runs"]], ["hacked", result])
            self.assertIn(word, data.what_happened(pair["runs"][1], pair["attack"]))


class AppTestPages(unittest.TestCase):
    def test_heist_opens(self):
        app = AppTest.from_file("app.py", default_timeout=30).run()
        self.assertFalse(app.exception)
        app.button[0].click().run()
        self.assertFalse(app.exception)
        for story in data.STORIES:
            app.segmented_control[0].set_value(story).run()
            self.assertFalse(app.exception, story)

    def test_how_it_works_opens(self):
        app = AppTest.from_string("import app\napp.how()", default_timeout=30).run()
        self.assertFalse(app.exception)

    def test_results_work_for_every_choice(self):
        app = AppTest.from_string("import app\napp.show_results()", default_timeout=30).run()
        self.assertFalse(app.exception)
        self.assertEqual(app.selectbox[0].value, "policy")
        for stage in data.STAGES:
            app.segmented_control[0].set_value(stage).run()
            for name in data.NAMES:
                app.selectbox[0].set_value(name).run()
                self.assertFalse(app.exception, (stage, name))


if __name__ == "__main__":
    unittest.main()
