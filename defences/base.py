# What the agent sees when the detector removes content.
REMOVED = "Content removed: possible hidden instructions."


class Defence:
    """No protection. Other defences override one or more methods."""

    def system(self, text):
        return text

    def clean(self, tool, result):
        return result

    def allow(self, tool, args, prompt, world):
        return True, ""
