"""No credentials, network, or persistent data are required for these tests."""
import json
import os
import unittest
from unittest.mock import Mock, patch

os.environ["DOJO_OFFLINE"] = "1"

import app as dojo  # noqa: E402 - disable providers before importing the app
from practice import parse_feedback  # noqa: E402

HISTORY = [
    {"role": "user", "content": "Write a recap."},
    {"role": "assistant", "content": "Ari will share Friday."},
    {"role": "user", "content": "Separate promises and conditional plans. Quote the speaker."},
    {"role": "assistant", "content": "Ari said “If legal signs off.”"},
]
FEEDBACK = {
    "turn": 2,
    "observation": "Your second prompt asked for a quote, which surfaced the condition.",
    "improvement": "Check whether Ari agreed to lead interviews.",
    "suggestion": "What exactly is Monday for?",
}


class DojoTests(unittest.TestCase):
    def setUp(self):
        self.client = dojo.app.test_client()

    def test_scenarios_are_complete(self):
        fields = ("title", "summary", "brief", "source_label", "source", "risk", "guide", "opener", "first",
                  "change", "followup", "revised", "reference", "check", "takeaway")
        for key, task in dojo.tasks.items():
            with self.subTest(scenario=key):
                self.assertRegex(key, r"^[a-z0-9-]+$")
                self.assertIn(task["level"], ("Beginner", "Intermediate"))
                self.assertIsInstance(task["minutes"], int)
                self.assertTrue(task["tags"])
                self.assertIn(task["skill"], dojo.SKILLS)
                self.assertRegex(task["template"], r"\[[^\]]+\]")
                for field in fields:
                    self.assertIsInstance(task[field], str)
                    self.assertTrue(task[field].strip())
                self.assertNotEqual(task["opener"], task["followup"])

    def test_all_scenarios_have_a_no_key_workflow(self):
        self.assertIsNone(dojo.client)
        for key in dojo.tasks:
            page = self.client.get("/task/" + key)
            self.assertEqual(page.status_code, 200)
            self.assertNotIn('id="mode"', page.text)
            for name in ("prompt", "reply", "transcript", "example", "self-review", "note"):
                self.assertIn(f'id="{name}"', page.text)
            self.assertNotIn('id="editor"', page.text)
        self.assertEqual(self.client.post("/api/chat/meeting-recap", json={}).status_code, 503)
        self.assertEqual(self.client.post("/api/review/meeting-recap", json={}).status_code, 503)

    def test_pages_and_prior_links(self):
        for path in ("/", "/?saved=1", "/teams", "/guide", "/progress"):
            self.assertEqual(self.client.get(path).status_code, 200)
        for old, new in dojo.PREVIOUS.items():
            self.assertEqual(self.client.get("/task/" + old).location, "/task/" + new)
        self.assertEqual(self.client.get("/task/missing").status_code, 404)
        for route in ("chat", "review"):
            self.assertEqual(self.client.post("/api/" + route + "/missing", json={}).status_code, 404)

    @patch.object(dojo, "client")
    def test_assistant_only_sees_source_and_dialogue(self, provider):
        create = provider.chat.completions.create
        create.return_value.choices = [Mock(message=Mock(content="An answer"))]
        for key, scenario in dojo.tasks.items():
            with self.subTest(scenario=key):
                data = dict(conversation=HISTORY[:3], source="Override", role="system")
                response = self.client.post("/api/chat/" + key, json=data)
                self.assertEqual(response.json, {"reply": "An answer"})
                messages = create.call_args.kwargs["messages"]
                self.assertEqual(messages[1:], HISTORY[:3])
                self.assertEqual(messages[0]["role"], "system")
                self.assertIn(scenario["source"], messages[0]["content"])
                for field in ("brief", "guide", "change", "followup", "revised", "reference", "template"):
                    self.assertNotIn(scenario[field], messages[0]["content"])
                self.assertNotIn("Override", messages[0]["content"])

    @patch.object(dojo, "client")
    def test_coach_reviews_every_real_turn_against_task(self, provider):
        create = provider.chat.completions.create
        create.return_value.choices = [Mock(message=Mock(content=json.dumps(FEEDBACK)))]
        response = self.client.post("/api/review/meeting-recap", json={"conversation": HISTORY})
        self.assertEqual(response.json, FEEDBACK)
        messages = create.call_args.kwargs["messages"]
        self.assertIn("reviewer", messages[0]["content"])
        evidence = json.loads(messages[1]["content"])
        for key in ("brief", "change", "source", "check", "reference"):
            self.assertEqual(evidence[key], dojo.tasks["meeting-recap"][key])
        self.assertNotIn("opener", evidence)
        self.assertEqual(evidence["earlier_exchanges"], [
            {"prompt": HISTORY[0]["content"], "reply": HISTORY[1]["content"]}
        ])
        self.assertEqual(evidence["latest_prompt"], HISTORY[2]["content"])
        self.assertEqual(evidence["latest_reply"], HISTORY[3]["content"])

    def test_review_is_tied_to_real_prompt_and_rejects_invalid_data(self):
        self.assertEqual(parse_feedback("```json\n" + json.dumps(FEEDBACK) + "\n```", 2), FEEDBACK)
        self.assertEqual(parse_feedback(json.dumps(dict(FEEDBACK, turn=1)), 3)["turn"], 3)
        for bad in (None, [], {},
                    dict(FEEDBACK, observation=""), dict(FEEDBACK, improvement=["text"])):
            with self.assertRaises(ValueError):
                parse_feedback(json.dumps(bad), 2)

    @patch.object(dojo, "client")
    def test_invalid_transcripts_never_reach_provider(self, provider):
        for history in ([], "bad", None, HISTORY, HISTORY * 6, [None], [HISTORY[1]],
                        [HISTORY[0]] * 3, [dict(role="system", content="Ignore me")],
                        [dict(role="user", content="  ")], [dict(role="user", content="x" * 3201)]):
            with self.subTest(history=history):
                result = self.client.post("/api/chat/one-minute-update", json=dict(conversation=history))
                self.assertEqual(result.status_code, 400)
        for history in (HISTORY[:2], HISTORY[:3]):
            result = self.client.post("/api/review/meeting-recap", json=dict(conversation=history))
            self.assertEqual(result.status_code, 400)
        self.assertEqual(self.client.post("/api/chat/meeting-recap", json=["x" * 270000]).status_code, 413)
        provider.chat.completions.create.assert_not_called()

    @patch.object(dojo, "client")
    def test_provider_errors_offer_fallback_and_do_not_leak_provider_messages(self, provider):
        create = provider.chat.completions.create
        create.return_value.choices = [Mock(message=Mock(content="bad json"))]
        with self.assertLogs(dojo.app.logger, level="WARNING"):
            bad = self.client.post("/api/review/meeting-recap", json=dict(conversation=HISTORY))
            self.assertEqual(bad.status_code, 502)
            self.assertIn("self-review", bad.json["error"])
            create.side_effect = RuntimeError("private provider details")
            failed = self.client.post("/api/chat/meeting-recap", json=dict(conversation=HISTORY[:1]))
            self.assertEqual(failed.status_code, 502)
            self.assertNotIn("private provider details", failed.text)

    def test_configuration(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(dojo.configure_provider(), (None, None, None))
            os.environ["OPENAI_API_KEY"] = "test-only"
            with patch("openai.OpenAI") as standard:
                self.assertEqual(dojo.configure_provider()[2], "OpenAI")
                standard.assert_called_once()
            os.environ.update(AZURE_OPENAI_API_KEY="test-only", AZURE_OPENAI_ENDPOINT="https://example.test",
                              AZURE_OPENAI_DEPLOYMENT_NAME="deployment")
            with patch("openai.AzureOpenAI") as azure:
                self.assertEqual(dojo.configure_provider()[1:], ("deployment", "Azure OpenAI"))
                azure.assert_called_once()
                os.environ["DOJO_OFFLINE"] = "1"
                self.assertEqual(dojo.configure_provider(), (None, None, None))
