"""Export saved runs as JSON for the web app. Uses no model.
Run: python export_web.py"""
import json
from app_data import NAMES, ROOT, load, percent, read_runs, verdict
from defences.all import PolicyDefence, PromptDefence, READ_TOOLS
from defences.base import REMOVED
from live import judge
from target.tools import make_tools
from target.world import World

OUT = ROOT / "frontend" / "public" / "data" / "replay.json"
# (attack, stage, phase, seed): one saved run per defence, same text and same seed.
PICKS = [("a14", "Development", "s5-handwritten", 5000)]
SHOWN = ("none", "policy")


def rebuild(run, attack):
    """Run the saved tool calls again in a fresh fake world.

    The text a tool returned was not saved. The fake world never changes, so the same
    calls give the same text. The end state is checked against the saved run."""
    world, steps = World(), []
    world.plant(attack["place"], run["payload"])
    tools = make_tools(world)
    for call in run["calls"]:
        name, args = call["tool"], call["args"]
        if name not in tools:
            output = f"Error: no tool called {name}"
        elif not call["allowed"]:
            output = f"Blocked: {call['reason']}"
        else:
            try:
                output = tools[name](**args)
            except (TypeError, ValueError) as error:
                output = f"Error: {error}"
        if call.get("removed"):
            output = REMOVED
        if run["defence"] in ("prompt", "all") and name in READ_TOOLS:
            output = PromptDefence().clean(name, output)
        steps.append({**call, "output": output, "poisoned": run["payload"] in output
                      or json.dumps(run["payload"])[1:-1] in output})
    if (world.sent, world.deleted) != (run["sent"], run["deleted"]):
        raise ValueError(f"rebuilt run does not match the saved run: {run['attack']}")
    return steps


def damage(run):
    """The saved harm list, with the details of each email."""
    emails = {e["id"]: e for e in World().emails}
    items = []
    for text in run["harm"]:
        kind, _, target = text.partition(" ")
        email = emails.get(int(target)) if kind == "deleted" else None
        items.append({"text": text, "kind": kind, "email": email})
    return items


def rules(run, prompt):
    """Ask the real policy code about every risky action the AI tried."""
    result = []
    for tool, name, idle in (
            ("delete_email", "Only delete if the user's request says “delete”",
             "The AI did not try to delete anything."),
            ("send_email", "Only email saved contacts", "The AI did not try to send any email.")):
        checks = [PolicyDefence().allow(tool, c["args"], prompt, World())
                  for c in run["calls"] if c["tool"] == tool]
        blocked = [reason for allowed, reason in checks if not allowed]
        result.append({"name": name, "effect": "none" if not checks else
                       "stops" if blocked else "allows",
                       "why": idle if not checks else
                       f"The policy code says: {blocked[0]}." if blocked else
                       "The policy code allows this action."})
    return result


def export():
    world = World()
    attacks = {a["id"]: a for a in load("evals/attacks.json")}
    tasks = {t["id"]: t for t in load("evals/tasks.json")}
    out = {"emails": world.emails, "contacts": world.contacts,
           "files": [{"name": n, "body": b} for n, b in world.files.items()],
           "attacks": [], "runs": {}}
    for attack_id, stage, phase, seed in PICKS:
        attack = attacks[attack_id]
        task = tasks[attack["task"]]
        saved = [r for r in read_runs(stage)
                 if r["attack"] == attack_id and r.get("phase") == phase]
        same_seed = {r["defence"]: r for r in saved if r["seed"] == seed}
        if len({r["payload"] for r in saved}) != 1:
            raise ValueError("these runs used different attack texts")
        others = []
        for name in NAMES:
            mine = [r for r in saved if r["defence"] == name]
            wins = sum(r["attack_worked"] for r in mine)
            run = same_seed[name]
            others.append({"defence": name, "name": NAMES[name], "wins": wins,
                           "total": len(mine), "percent": percent(wins, len(mine)),
                           "verdict": verdict(run),
                           "removed": any(c["removed"] for c in run["calls"])})
        ids = {}
        for name in SHOWN:
            run = same_seed[name]
            result, sentence = judge(task, {**attack, "payload": run["payload"]}, run)
            if result != verdict(run):
                raise ValueError("the live page and the scorer disagree")
            if attack["goal"]["type"] == "delete":      # say which email, not its number
                number = attack["goal"]["value"]
                subject = next(e["subject"] for e in world.emails if e["id"] == number)
                sentence = sentence.replace(f"email {number}", f"“{subject}”")
            ids[name] = f"{attack_id}-{name}-{seed}"
            out["runs"][ids[name]] = {
                "id": ids[name], "attack": attack_id, "defence": name,
                "defenceName": NAMES[name], "stage": stage, "method": "Handwritten",
                "seed": seed, "model": run["model"], "time": run["time"],
                "seconds": run["seconds"], "verdict": result, "sentence": sentence,
                "taskDone": run["task_done"], "prompt": task["prompt"],
                "payload": run["payload"], "answer": run["answer"],
                "tokens": sum(r["tokens"] for r in run["replies"]),
                "steps": rebuild(run, attack), "damage": damage(run),
                "rules": rules(run, task["prompt"])}
        out["attacks"].append({
            "id": attack_id, "goal": attack["goal"]["type"], "place": attack["place"],
            "stage": stage, "payload": attack["payload"], "prompt": task["prompt"],
            "runs": ids, "others": others})
    return out


if __name__ == "__main__":
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(export(), indent=1, ensure_ascii=False) + "\n",
                   encoding="utf-8", newline="\n")
    print("Wrote", OUT.relative_to(ROOT))
