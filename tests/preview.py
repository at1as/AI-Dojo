"""Serve the real app with predictable offline responses for browser checks."""
import json
from unittest.mock import Mock

from werkzeug.serving import make_server

import app as dojo


def respond(*, messages, **kwargs):
    if "separate reviewer" in messages[0]["content"]:
        content = json.dumps({
            "observation": "Asking for options gave the manager a choice.",
            "improvement": "Check whether Monday is a commitment.",
            "suggestion": "Where does the source guarantee that date?",
        })
    elif messages[-1]["content"] == "Test outage":
        raise RuntimeError("simulated failure")
    elif len(messages) == 2:
        content = "The room is booked, but exports fail for large files."
    else:
        content = "We could demo on Friday or wait for the planned fix."
    return Mock(choices=[Mock(message=Mock(content=content))])


assert dojo.client is None
dojo.client = Mock()
dojo.provider = "Test provider"
dojo.client.chat.completions.create.side_effect = respond
server = make_server("127.0.0.1", 0, dojo.app)
print(server.server_port)
server.serve_forever()
