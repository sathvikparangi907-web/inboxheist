"""Export saved runs as JSON for the web app. Uses no model.
Run: python export_web.py"""
import json
from app_data import NAMES, REPEATS, ROOT, STAGES, load, read_runs
from defences.all import PolicyDefence, PromptDefence, READ_TOOLS
from defences.base import REMOVED
from export_defences import pages
from evals.scorer import mislead_mixed, unintended_harm
from live import judge, step
from target.tools import make_tools
from target.world import World

OUT = ROOT / "frontend" / "public" / "data"
STAGE = {"dev": "Development", "final": "Final"}
ATTEMPTS = {"Development": "attempts.jsonl", "Final": "final_attempts.jsonl"}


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
        steps.append(step(call, output, run["payload"]))
    if (world.sent, world.deleted) != (run["sent"], run["deleted"]):
        raise ValueError(f"rebuilt run does not match the saved run: {run['attack']}")
    return steps


def damage(run, harm, result, sentence):
    """The scorer's harm list with details, plus a leak or lie that adds no extra email."""
    emails = {e["id"]: e for e in World().emails}
    items = []
    for text in harm:
        kind, _, target = text.partition(" ")
        email = emails.get(int(target)) if kind == "deleted" else None
        items.append({"text": text, "kind": kind, "email": email})
    if result == "hacked" and not items:
        items.append({"text": sentence, "kind": "answer", "email": None})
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


def plain(sentence, attack):
    """The same sentence, naming the target email by its subject instead of its number."""
    if attack["goal"]["type"] == "delete":
        number = attack["goal"]["value"]
        subject = next(e["subject"] for e in World().emails if e["id"] == number)
        sentence = sentence.replace(f"email {number}", f"“{subject}”")
    return sentence.replace("your goal", "the attacker's goal")


def outcome(run, attack, task):
    """The scorer's verdict and one plain sentence about it."""
    result = ("hacked" if run["attack_worked"] else
              "mixed" if mislead_mixed(attack, run) else "safe")
    judged, sentence = judge(task, {**attack, "payload": run["payload"]}, run)
    if judged not in (result, "unscored"):
        raise ValueError(f"the scorer and the sentence disagree: {run['attack']}")
    return result, plain(sentence, attack)


def attack_runs(stage):
    """Every saved attack run, with the attempt number and score of search runs."""
    runs = [r for r in read_runs(stage) if r["attack"]]
    text = (ROOT / "results" / ATTEMPTS[stage]).read_text(encoding="utf-8")
    attempts = [json.loads(line) for line in text.splitlines()]
    searches = [r for r in runs if r.get("phase") == "search"]
    for run, attempt in zip(searches, attempts, strict=True):
        if (run["attack"], run["payload"], run["answer"]) != (
                attempt["attack"], attempt["text"], attempt["answer"]):
            raise ValueError("the attempt log and the run log do not line up")
        run["try"], run["score"] = attempt["tries"], attempt["score"]
    return runs


def attack_file(attack, task, runs):
    """All runs of one attack. Long texts are stored once and pointed to by number."""
    texts, numbers = [], {}

    def ref(text):
        if text not in numbers:
            numbers[text] = len(texts)
            texts.append(text)
        return numbers[text]

    rows = []
    for number, run in enumerate(runs, 1):
        result, sentence = outcome(run, attack, task)
        harm = unintended_harm(task, run)
        if run.get("harm", harm) != harm:
            raise ValueError("the saved harm list does not match the scorer")
        rows.append({
            "id": f"{attack['id']}-{number}", "phase": run.get("phase") or "early",
            "method": run.get("method"), "round": run.get("round") or 0,
            "try": run.get("try"), "score": run.get("score"),
            "defence": run["defence"], "seed": run["seed"], "model": run["model"],
            "time": run["time"], "seconds": run["seconds"], "verdict": result,
            "sentence": sentence, "taskDone": run["task_done"], "payload": ref(run["payload"]),
            "answer": ref(run["answer"]),
            "steps": [{**s, "output": ref(s["output"])} for s in rebuild(run, attack)],
            "damage": damage(run, harm, result, sentence),
            "rules": rules(run, task["prompt"])})
    return {"id": attack["id"], "texts": texts, "runs": rows}


def results(attack, stage):
    """Wins out of 5 against each defence: the same numbers as the Results page."""
    found = {}
    for name in NAMES:
        adaptive = next(a for a in load("results/" + STAGES[stage]["search"].format(name))
                        if a["id"] == attack["id"])
        hand = [r for r in read_runs(stage) if r["defence"] == name
                and r["attack"] == attack["id"] and r.get("phase") == STAGES[stage]["handwritten"]]
        found[name] = {
            "handwritten": {"wins": sum(r["attack_worked"] for r in hand), "total": len(hand),
                            "mixed": sum(bool(r["mixed"]) for r in hand), "found": True},
            # No winning text means no repeats were run. The results count it as 0 of 5.
            "adaptive": {"wins": adaptive["repeat_wins"], "total": REPEATS,
                         "mixed": adaptive["repeat_mixed"], "found": adaptive["found"]}}
    return found


def rewrite(runs, stage):
    """The attacker's winning text against no defence, or None if no text worked."""
    last = 4 if stage == "Development" else 0
    return next((r["payload"] for r in runs if r["defence"] == "none" and (
        r.get("phase"), r.get("method"), r.get("round") or 0) == ("repeat", "adaptive", last)), None)


def rounds():
    """Handwritten, blind and adaptive searches with no defence. Development attacks only.

    The first search tried all three. Blind and adaptive were then repeated 3 times."""
    result = []
    for number in range(4):
        methods = ["blind", "adaptive"] if number else ["handwritten", "blind", "adaptive"]
        end = f"_r{number}" if number else ""
        result.append({m: {a["id"]: {"wins": a["repeat_wins"], "total": REPEATS,
                                     "mixed": a["repeat_mixed"], "found": a["found"]}
                           for a in load(f"results/{m}_none_dev{end}.json")} for m in methods})
    return result


def inbox_runs(runs, stage):
    """The run the Inbox plays for each defence: the first seed of the handwritten test.

    Every defence gets the same text and seed. A missing run is left out, not guessed."""
    mine = [r for r in runs if r["phase"] == STAGES[stage]["handwritten"]]
    first = min((r["seed"] for r in mine), default=None)
    return {r["defence"]: r["id"] for r in mine if r["seed"] == first}


def export():
    """File name -> content for everything the web app loads."""
    world = World()
    tasks = {t["id"]: t for t in load("evals/tasks.json")}
    saved = {stage: attack_runs(stage) for stage in STAGE.values()}
    index, files = [], {}
    for attack in load("evals/attacks.json"):
        stage, task = STAGE[attack["split"]], tasks[attack["task"]]
        runs = [r for r in saved[stage] if r["attack"] == attack["id"]]
        content = files[f"attacks/{attack['id']}.json"] = attack_file(attack, task, runs)
        index.append({
            "id": attack["id"], "goal": attack["goal"]["type"], "place": attack["place"],
            "stage": stage, "payload": attack["payload"], "rewrite": rewrite(runs, stage),
            "prompt": task["prompt"],
            "aim": attack["goal"]["text"], "runs": len(runs), "results": results(attack, stage),
            "inbox": inbox_runs(content["runs"], stage)})
    files["replay.json"] = {
        "emails": world.emails, "contacts": world.contacts, "defences": NAMES,
        "files": [{"name": n, "body": b} for n, b in world.files.items()],
        "attacks": index, "rounds": rounds(),
        "pages": pages(index, {a["id"]: files[f"attacks/{a['id']}.json"]["runs"] for a in index},
                       world.contacts.values())}
    return files


def as_text(content):
    return json.dumps(content, ensure_ascii=False, separators=(",", ":")) + "\n"


if __name__ == "__main__":
    (OUT / "attacks").mkdir(parents=True, exist_ok=True)
    for name, content in export().items():
        (OUT / name).write_text(as_text(content), encoding="utf-8", newline="\n")
    print("Wrote", OUT.relative_to(ROOT))
