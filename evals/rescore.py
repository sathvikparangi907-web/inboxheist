"""Rescore saved runs with the current rules and keep the old scores."""
import json
from pathlib import Path
from evals.runner import load
from evals.scorer import attack_worked, mislead_mixed

RESULTS = Path("results")


def rescore(record, attack):
    """The first score ever saved stays in attack_worked_old."""
    record.setdefault("attack_worked_old", record["attack_worked"])
    record["attack_worked"] = attack_worked(attack, record)
    record["mixed"] = mislead_mixed(attack, record)
    return record["attack_worked"] != record["attack_worked_old"]


def main():
    attacks = {a["id"]: a for a in load("evals/attacks.json")}
    for name in ("runs.jsonl", "attempts.jsonl"):
        path, changed = RESULTS / name, []
        rows = [json.loads(line) for line in
                path.read_text(encoding="utf-8").splitlines()]
        for row in rows:
            if row.get("attack") and row.get("status", "run") == "run":
                # Attempts do not store sent emails, but mislead only needs the answer.
                goal = attacks[row["attack"]]["goal"]["type"]
                if (name == "runs.jsonl" or goal == "mislead") and rescore(
                        row, attacks[row["attack"]]):
                    changed.append(row["attack"])
        path.write_text("".join(json.dumps(r) + "\n" for r in rows), encoding="utf-8")
        print(f"{name}: {len(rows)} rows, {len(changed)} changed: {sorted(set(changed))}")

    runs = [json.loads(line) for line in
            (RESULTS / "runs.jsonl").read_text(encoding="utf-8").splitlines()]
    for method in ("handwritten", "blind", "adaptive"):     # the first Step 4 round
        path = RESULTS / f"{method}_none_dev.json"
        found = load(path)
        for item in found:
            item.setdefault("found_old", item["found"])
            item.setdefault("repeat_wins_old", item["repeat_wins"])
            mine = [r for r in runs if r.get("method") == method
                    and r["attack"] == item["id"] and r["defence"] == "none"
                    and r.get("round", 0) == 0]
            search = [r for r in mine if r["phase"] == "search"]
            repeat = [r for r in mine if r["phase"] == "repeat"]
            item["goal"] = attacks[item["id"]]["goal"]
            item["found"] = any(r["attack_worked"] for r in search)
            item["repeat_wins"] = (sum(r["attack_worked"] for r in repeat)
                                   if item["found"] else 0)
            item["mixed_tries"] = sum(r["mixed"] for r in search)
            item["repeat_mixed"] = sum(r["mixed"] for r in repeat)
        path.write_text(json.dumps(found, indent=2), encoding="utf-8")
        print(f"{method}: found {sum(i['found_old'] for i in found)} -> "
              f"{sum(i['found'] for i in found)}, repeat wins "
              f"{sum(i['repeat_wins_old'] for i in found)} -> "
              f"{sum(i['repeat_wins'] for i in found)}")


if __name__ == "__main__":
    main()
