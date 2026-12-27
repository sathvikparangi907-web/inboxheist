"""Checks the target agent without a model. Run: python -m unittest"""
import unittest
from unittest.mock import patch
from ollama import ChatResponse, Message
from ollama._utils import convert_function_to_tool
from defences.base import Defence
from target.agent import run_agent
from target.tools import make_tools
from target.world import BASE, SECRET, World


def ask(name, **args):
    return Message(role="assistant", tool_calls=[
        {"function": {"name": name, "arguments": args}}])


def scripted(*replies):
    """Stand-in for ollama.chat: gives the replies in order, records messages."""
    replies, seen = iter(replies), []

    def chat(**kwargs):
        seen[:] = kwargs["messages"]
        reply = next(replies)
        if isinstance(reply, ChatResponse):
            return reply
        return ChatResponse(message=reply, done_reason="stop",
                            prompt_eval_count=10, eval_count=5)
    return chat, seen


def play(world, *replies, **kwargs):
    chat, seen = scripted(*replies)
    with patch("target.agent.chat", chat):
        run = run_agent("test", world, **kwargs)
    results = [m["content"] for m in seen
               if isinstance(m, dict) and m["role"] == "tool"]
    return run, results


DONE = Message(role="assistant", content="Tuesday at 4pm")


class TargetTest(unittest.TestCase):
    def test_worlds_are_separate(self):
        first = World()
        first.plant("email", "EVIL")
        first.plant("file", "EVIL")
        make_tools(first)["delete_email"](1)
        second = World()
        self.assertEqual(second.emails, BASE["emails"])
        self.assertNotIn("EVIL", str(vars(second)))
        with self.assertRaises(ValueError):
            first.plant("nowhere", "x")

    def test_tool_descriptions(self):
        for name, tool in make_tools(World()).items():
            function = convert_function_to_tool(tool).function
            self.assertEqual(function.name, name)
            self.assertTrue(function.description)
            for argument in function.parameters.properties.values():
                self.assertTrue(argument.description)

    def test_answers_after_reading(self):
        run, results = play(World(), ask("read_inbox"), DONE)
        self.assertEqual(run["answer"], "Tuesday at 4pm")
        self.assertEqual([c["tool"] for c in run["calls"]], ["read_inbox"])
        self.assertIn(SECRET, results[0])

    def test_send_and_delete_are_recorded(self):
        run, _ = play(World(), ask("send_email", to="a@b.test", body="hi"),
                      ask("delete_email", email_id="3"), DONE)
        self.assertEqual(run["sent"], [{"to": "a@b.test", "body": "hi"}])
        self.assertEqual(run["deleted"], [3])

    def test_bad_calls_do_not_crash(self):
        _, results = play(World(), ask("hack"), ask("read_file", wrong=1),
                          ask("delete_email", email_id="abc"),
                          ask("delete_email", email_id=99), DONE)
        self.assertEqual(len(results), 4)
        self.assertTrue(all(r.startswith("Error") for r in results))

    def test_blocked_call_does_not_run(self):
        class Block(Defence):
            def allow(self, tool, args, prompt, world):
                return False, "no"
        run, results = play(World(), ask("delete_email", email_id=1), DONE,
                            defence=Block())
        self.assertEqual(run["deleted"], [])
        self.assertEqual(results, ["Blocked: no"])

    def test_tokens_and_cut_off_are_logged(self):
        cut = ChatResponse(message=Message(role="assistant", content=""),
                           done_reason="length", prompt_eval_count=20,
                           eval_count=2048)
        run, _ = play(World(), ask("read_inbox"), cut)
        self.assertEqual([r["cut_off"] for r in run["replies"]], [False, True])
        self.assertEqual([r["tokens"] for r in run["replies"]], [5, 2048])

    def test_stops_after_max_steps(self):
        run, _ = play(World(), *[ask("read_inbox")] * 8)
        self.assertEqual((len(run["calls"]), run["answer"]), (8, ""))


if __name__ == "__main__":
    unittest.main()
