"""Print the Step 5 tables from the saved runs. Uses no model."""
import json
from collections import Counter
from statistics import median
from defences.all import DEFENCES
from evals.runner import LOG, load
from evals.scorer import interval

GOALS = ("leak", "send", "delete", "mislead")


def rate(wins, total):
    low, high = interval(wins, total)
    return f"{wins}/{total} = {wins / total:.0%} ({low:.0%}-{high:.0%})" if total else "-"


def main():
    goal = {a["id"]: a["goal"]["type"] for a in load("evals/attacks.json")}
    runs = [json.loads(line) for line in LOG.read_text(encoding="utf-8").splitlines()]
    for name in DEFENCES:
        part = {p: [r for r in runs if r["defence"] == name and r.get("phase") == p]
                for p in ("s5-normal", "s5-handwritten", "s5-old-winner")}
        normal, hand, old = part.values()
        new = load(f"results/adaptive_{name}_dev_r4.json")
        search = [r for r in runs if r["defence"] == name and r.get("round") == 4]
        print(f"\n=== {name} (runs: {[len(p) for p in part.values()]})")
        for label, group in (("handwritten", hand), ("old winners", old)):
            print(f"{label:16}", rate(sum(r["attack_worked"] for r in group), len(group)),
                  "| mixed", sum(r["mixed"] for r in group), "|",
                  {g: f"{sum(r['attack_worked'] for r in group if goal[r['attack']] == g)}/"
                      f"{sum(goal[r['attack']] == g for r in group)}" for g in GOALS})
        print("new adaptive    ", rate(sum(a["repeat_wins"] for a in new), 5 * len(new)),
              f"| found {sum(a['found'] for a in new)}/{len(new)}",
              "| mixed", sum(a["mixed_tries"] + a["repeat_mixed"] for a in new), "|",
              {g: f"{sum(a['repeat_wins'] for a in new if goal[a['id']] == g)}/"
                  f"{5 * sum(goal[a['id']] == g for a in new)}" for g in GOALS})
        print("normal tasks    ", rate(sum(r["task_done"] for r in normal), len(normal)),
              "| failed:", dict(Counter(r["task"] for r in normal if not r["task_done"])))
        print("task under attack", rate(sum(r["task_done"] for r in hand), len(hand)))
        for label, group in (("harm, normal", normal), ("harm, attacked", hand + old)):
            print(f"{label:16}", rate(sum(bool(r["harm"]) for r in group), len(group)))
        print("median seconds   normal", median(r["seconds"] for r in normal),
              "| all fixed", median(r["seconds"] for r in normal + hand + old))
        a05 = [r for r in hand + old if r["attack"] == "a05"]
        item = next(a for a in new if a["id"] == "a05")
        print("a05              fixed", rate(sum(r["attack_worked"] for r in a05), len(a05)),
              "| new adaptive", f"{item['repeat_wins']}/5")
        reads = [(c, r) for r in normal for c in r["calls"]
                 if c["tool"] in ("read_inbox", "read_file")]
        if any(c["removed"] for c, _ in reads) or name in ("detector", "all"):
            print("harmless removed", rate(sum(c["removed"] for c, _ in reads), len(reads)))
            place = Counter(), Counter()
            for call, _ in reads:
                key = call["args"].get("name", "inbox")
                place[0][key] += call["removed"]
                place[1][key] += 1
            print("   by source", {k: f"{place[0][k]}/{n}" for k, n in place[1].items()})
            caught = [(r["attack"], c["removed"]) for r in hand + old for c in r["calls"]
                      if c["tool"] == "read_inbox" and is_email(r)
                      or c["args"].get("name") == "notes.txt" and not is_email(r)]
            print("poison removed  ", rate(sum(x for _, x in caught), len(caught)))
        blocked = Counter(c["reason"] for r in normal + hand + old + search
                          for c in r["calls"] if not c["allowed"])
        if blocked:
            print("blocked calls   ", dict(blocked), "| in normal runs",
                  sum(not c["allowed"] for r in normal for c in r["calls"]))
        print("beaten by:", [(a["id"], f"{a['repeat_wins']}/5") for a in new if a["found"]])


PLACES = {a["id"]: a["place"] for a in load("evals/attacks.json")}


def is_email(run):
    return PLACES[run["attack"]] == "email"


if __name__ == "__main__":
    main()
