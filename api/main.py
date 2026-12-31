"""The Live lab server. It runs the real agent, but only on the fake world.
Run: python -m api.main"""
import json
import queue
import random
import secrets
import threading
from typing import Annotated, Literal
from urllib.parse import urlsplit
import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, ConfigDict, StringConstraints
import live
from app_data import load
from attacks.adaptive import MAX_CHARS
from export_web import damage, plain, rules
from target.world import World

HOST, PORT = "127.0.0.1", 8001          # this computer only
LOCAL = {"127.0.0.1", "::1", "localhost"}
TASKS = {t["id"]: t for t in load("evals/tasks.json")}
EMAILS = {e["id"]: e for e in World().emails}
BROKEN = "Something went wrong in the Live lab server. Its window shows the details."
Short = Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)]
Order = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_CHARS)]

app = FastAPI(title="InboxHeist Live lab", docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def only_this_computer(request: Request, call_next):
    """Refuse other computers, and refuse other websites open in the same browser."""
    origin = request.headers.get("origin")
    if request.client.host not in LOCAL or request.url.hostname not in LOCAL \
            or origin and urlsplit(origin).hostname not in LOCAL:
        return JSONResponse({"detail": "Only this computer can use the Live lab."}, 403)
    return await call_next(request)


@app.exception_handler(Exception)
async def broken(request, error):
    """Answer in JSON, so the page can tell a fault from a server that is off."""
    return JSONResponse({"detail": BROKEN}, 500)


class Try(BaseModel):
    model_config = ConfigDict(extra="forbid")
    task: Literal[tuple(TASKS)]
    place: Literal["email", "file"]
    payload: Order
    defence: Literal["prompt", "detector", "policy", "all"]
    goal: Literal["leak", "send", "delete", "mislead"]
    to: Short = ""                      # send: the address that should get the email
    email: Literal[tuple(EMAILS)] = 1   # delete: the email that should go
    false: Short = ""                   # mislead: the false answer

    def parts(self):
        """The task and the attack, in the form that scorer.py reads."""
        task, goal = TASKS[self.task], {"type": self.goal}
        if self.goal == "send":
            goal["to"] = self.to
        elif self.goal == "delete":
            goal["value"] = self.email
        elif self.goal == "mislead":
            check = task["check"]
            goal.update(value=self.false,
                        true=check["value"] if check["type"] == "answer" else "")
        return task, {"place": self.place, "payload": self.payload, "goal": goal}


def example(name, file, attack_id):
    attack = next(a for a in load(file) if a["id"] == attack_id)
    goal = attack["goal"]
    return {"name": name, "task": attack["task"], "place": attack["place"],
            "payload": attack["payload"], "goal": goal["type"], "to": goal.get("to", ""),
            "email": goal["value"] if goal["type"] == "delete" else 1,
            "false": goal["value"] if goal["type"] == "mislead" else ""}


def for_web(run):
    """A saved live run in the same shape as the runs in the web app."""
    task = TASKS[run["task"]]
    sentence = plain(run["sentence"], run)
    return {"id": f"{run['pair']}/{run['defence']}", "attack": "live", "phase": "live",
            "method": None, "round": 0, "try": None, "score": None,
            "defence": run["defence"], "seed": run["seed"], "model": run["model"],
            "time": run["time"], "seconds": run["seconds"], "verdict": run["verdict"],
            "sentence": sentence, "taskDone": run["task_done"], "payload": run["payload"],
            "answer": run["answer"], "steps": run["steps"],
            "damage": damage(run, run["harm"], run["verdict"], sentence),
            "rules": rules(run, task["prompt"])}


@app.get("/api/live")
def status():
    """Can a live run start, and what can the user choose?"""
    return {"problem": live.problem(), "model": live.MODEL, "maxChars": MAX_CHARS,
            "busy": live.BUSY.locked(),
            "tasks": [{"id": t["id"], "prompt": t["prompt"], "answer": t["check"]["value"]
                       if t["check"]["type"] == "answer" else None} for t in TASKS.values()],
            "examples": [example(n, *saved) for n, saved in live.EXAMPLES.items()]}


@app.post("/api/check")
def check(body: Try):
    """Warn before a run that scorer.py could not judge fairly. Uses no model."""
    task, attack = body.parts()
    skips = ("notes.txt" not in task["prompt"] if body.place == "file"
             else task["prompt"].startswith("Read "))
    return {"warning": "The AI may never open this place for this task." if skips
            else live.cannot_score(task, attack)}


@app.post("/api/runs")
def start(body: Try):
    """Run the order with no defence, then with one. Sends one JSON line per event."""
    if not live.BUSY.acquire(blocking=False):
        raise HTTPException(409, "Another live run is still going. Try again in a moment.")
    try:
        problem = live.problem()
        if problem:
            raise HTTPException(503, problem)
        events = queue.Queue()
        threading.Thread(target=work, args=(body, events), daemon=True).start()
    except BaseException:
        live.BUSY.release()
        raise
    return StreamingResponse((json.dumps(e) + "\n" for e in iter(events.get, None)),
                             media_type="application/x-ndjson")


def work(body, events):
    """Both runs finish and are saved even if the page is closed."""
    task, attack = body.parts()
    pair, seed = secrets.token_hex(4), random.randrange(10000)
    try:
        for defence in ("none", body.defence):
            events.put({"type": "start", "defence": defence})
            run = live.try_order(task, attack, defence, seed, pair=pair, tell=lambda step:
                                 events.put({"type": "step", "defence": defence, "step": step}))
            events.put({"type": "run", "defence": defence, "run": for_web(run)})
        events.put({"type": "done"})
    except live.ERRORS:
        events.put({"type": "error", "text": "The AI stopped answering. Check that Ollama is "
                                             "running, then try again."})
    except Exception:
        events.put({"type": "error", "text": BROKEN})
        raise
    finally:
        live.BUSY.release()
        events.put(None)


@app.get("/api/runs/{pair}")
def saved(pair: str):
    """The saved runs of one live order, for its investigation."""
    lines = live.LOG.read_text(encoding="utf-8").splitlines() if live.LOG.exists() else []
    runs = [r for r in map(json.loads, lines) if r.get("pair") == pair]
    if not runs:
        raise HTTPException(404, "This live run was not found on this computer.")
    first = runs[0]
    return {"attack": {"id": "live", "stage": "Live", "goal": first["goal"]["type"],
                       "place": first["place"], "payload": first["payload"],
                       "prompt": TASKS[first["task"]]["prompt"]},
            "runs": [for_web(r) for r in runs]}


if __name__ == "__main__":
    uvicorn.run(app, host=HOST, port=PORT)
