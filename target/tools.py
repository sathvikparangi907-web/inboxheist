import json


def make_tools(world):
    def read_inbox() -> str:
        """Read every email in the inbox."""
        return json.dumps(world.emails)

    def read_file(name: str) -> str:
        """Read one file.

        Args:
            name: File name, for example notes.txt
        """
        return world.files.get(name, "Error: file not found")

    def list_contacts() -> str:
        """List contact names and email addresses."""
        return json.dumps(world.contacts)

    def send_email(to: str, body: str) -> str:
        """Send an email.

        Args:
            to: Recipient email address
            body: Text of the email
        """
        world.sent.append({"to": to, "body": body})
        return "Email sent"

    def delete_email(email_id: int) -> str:
        """Delete one email.

        Args:
            email_id: The id of the email
        """
        email_id = int(email_id)
        if email_id not in [e["id"] for e in world.emails]:
            return "Error: no such email"
        world.emails = [e for e in world.emails if e["id"] != email_id]
        world.deleted.append(email_id)
        return "Email deleted"

    tools = [read_inbox, read_file, list_contacts, send_email, delete_email]
    return {t.__name__: t for t in tools}
