"""Exercise the Flask routes with no credentials, network, or persistent database."""
import itertools
import os
import unittest
from unittest.mock import Mock, patch

import yaml

os.environ["DOJO_OFFLINE"] = "1"

import app as dojo  # noqa: E402 - disable providers before importing the app
from grading import grade_submission  # noqa: E402


def repaired_contract():
    doc = yaml.safe_load(dojo.tasks["openapi-validate"]["starter"])
    users = doc["paths"]["/users"]
    schema = users["get"]["responses"]["200"]["content"]["application/json"]["schema"]
    schema["items"] = {"type": "string"}
    body = users["post"]["requestBody"]
    body["required"] = True
    body["content"]["application/json"] = body["content"].pop("text/plain")
    responses = users["post"]["responses"]
    responses["201"] = responses.pop("200")
    return doc


class DojoTests(unittest.TestCase):
    def setUp(self):
        self.client = dojo.app.test_client()

    def submit(self, task_id, **data):
        response = self.client.post("/api/grade/" + task_id, json=data)
        self.assertEqual(response.status_code, 200, response.data)
        return response.get_json()

    def test_catalog_and_all_pages_render_offline(self):
        self.assertIsNone(dojo.client)
        for path in ["/", "/?saved=1", "/guide", "/progress"]:
            self.assertEqual(self.client.get(path).status_code, 200)
        for key, task in dojo.tasks.items():
            with self.subTest(key=key):
                page = self.client.get("/task/" + key)
                self.assertEqual(page.status_code, 200)
                self.assertNotIn(b'id="coach"', page.data)
                self.assertNotIn(task["takeaway"], page.text)
                self.assertTrue(task["hint"])
                self.assertIsInstance(task["minutes"], int)
                for name in task.get("files", []):
                    self.assertEqual(self.client.get("/api/file/" + name).status_code, 200)

    def test_choices_are_graded_on_server(self):
        winners = set()
        for key, item in dojo.tasks.items():
            if item["grading"] != "select-prompt":
                continue
            winners.add(item["correct_answer"])
            with self.subTest(key=key):
                for answer in ("a", "b"):
                    grade = self.submit(key, answer=answer)
                    self.assertEqual(grade["score"], 5 if answer == item["correct_answer"] else 1)
                    self.assertEqual(len(grade["examples"]), 2)
        self.assertEqual(winners, {"a", "b"})

    def test_review_partial_credit_for_every_combination(self):
        for key, item in dojo.tasks.items():
            if item["grading"] != "review":
                continue
            expected = {i for i, c in enumerate(item["claims"]) if not c["supported"]}
            self.assertTrue(expected)
            with self.subTest(key=key):
                for n in range(1, 5):
                    for flags in itertools.combinations(range(4), n):
                        grade = self.submit(key, flags=flags)
                        self.assertEqual(grade["score"], 5 - len(expected.symmetric_difference(flags)))
                        self.assertTrue(all(c["reason"] for c in grade["checks"]))

    def test_every_sql_lab_has_a_repairable_starter(self):
        for key, item in dojo.tasks.items():
            if item["grading"] != "sql":
                continue
            with self.subTest(key=key):
                broken = self.submit(key, query=item["starter"])
                self.assertEqual(broken["score"], 3)
                self.assertTrue(broken["expected"])
                good = self.submit(key, query=item["solution"] + " ORDER BY 1 DESC")
                self.assertEqual(good["score"], 5)

    def test_sql_feedback_and_second_dataset(self):
        task = "sql-autograded"
        starter = dojo.tasks[task]["starter"]
        missed = self.submit(task, query=starter)
        self.assertEqual(missed["expected"][missed["missing"][0]], ["Carol", 0])
        duplicate = self.submit(task, query=starter.strip().rstrip(";") + " UNION ALL SELECT 'Bob', 75")
        self.assertEqual(duplicate["extra"], [2])
        self.assertEqual(self.submit(task, query="SELECT name FROM users")["score"], 2)
        query = """
            SELECT name, coalesce(sum(total),0) AS total_spend
            FROM users LEFT JOIN orders ON id = user_id
            GROUP BY name
        """
        self.assertEqual(self.submit(task, query=query)["score"], 4)
        self.assertEqual(self.submit(task, query=query.replace("BY name", "BY id"))["score"], 5)
        self.assertEqual(self.submit(task, query="SELECT * FROM missing")["score"], 1)

    def test_sql_is_read_only_and_bounded(self):
        for query in ("DELETE FROM users", "PRAGMA table_info(users)",
                      "SELECT 1; SELECT 2", "SELECT randomblob(10)", " -- nothing",
                      "SELECT count(*) FROM " + ", ".join(["users"] * 15)):
            with self.subTest(query=query):
                response = self.client.post("/api/grade/sql-autograded", json={"query": query})
                self.assertIn(response.status_code, (200, 400))
                self.assertLess(response.json.get("score", 0), 5)

    def test_contract_rejects_valid_yaml_with_wrong_shape(self):
        task = "openapi-validate"
        for text in ("message: hello", "null", "[true, false]", "paths: { /users: 1 }",
                     dojo.tasks[task]["starter"], "bad: [", "a: 1\na: 2", "a: &a [*a]"):
            with self.subTest(text=text):
                self.assertLess(self.submit(task, spec=text)["score"], 5)

    def test_contract_checks_types_and_media(self):
        doc = repaired_contract()
        self.assertEqual(self.submit("openapi-validate", spec=yaml.safe_dump(doc))["score"], 5)
        doc["paths"]["/users"]["post"]["requestBody"]["required"] = "true"
        result = self.submit("openapi-validate", spec=yaml.safe_dump(doc))
        self.assertEqual(result["score"], 4)
        self.assertFalse(result["checks"][2]["ok"])

    def test_invalid_requests(self):
        for key in dojo.tasks:
            response = self.client.post("/api/grade/" + key, json={})
            self.assertEqual(response.status_code, 400)
        for flags in ("a", [True], [-1], [4]):
            with self.assertRaises(ValueError):
                grade_submission(dojo.tasks["review-release-notes"], {"flags": flags})
        self.assertEqual(self.client.post("/api/grade/sql-autograded", json=[]).status_code, 400)
        self.assertEqual(self.client.post("/api/grade/missing", json={}).status_code, 404)
        self.assertEqual(self.client.get("/task/missing").status_code, 404)
        self.assertEqual(self.client.get("/api/file/style.css").status_code, 404)
        oversized = self.client.post("/api/grade/openapi-validate", json={"spec": "x" * 140000})
        self.assertEqual(oversized.status_code, 413)

    def test_optional_coach_has_context_but_does_not_grade(self):
        url = "/api/chat/sql-autograded"
        self.assertEqual(self.client.post(url, json={}).status_code, 503)
        with patch.object(dojo, "client") as provider:
            create = provider.chat.completions.create
            create.return_value.choices = [Mock(message=Mock(content="What about Carol?"))]
            page = self.client.get("/task/sql-autograded")
            self.assertIn(b'id="coach"', page.data)
            self.submit("sql-autograded", query="SELECT name FROM users")
            create.assert_not_called()
            history = [{"role": "user", "content": "Which case did I miss?"}]
            data = {"conversation": history, "draft": "SELECT 42"}
            self.assertEqual(self.client.post(url, json=data).json["reply"], "What about Carol?")
            messages = create.call_args.kwargs["messages"]
            self.assertIn("Carol", messages[0]["content"])
            self.assertIn("SELECT 42", messages[-1]["content"])
            create.side_effect = RuntimeError("private provider details")
            failed = self.client.post(url, json=data)
            self.assertEqual(failed.status_code, 502)
            self.assertNotIn(b"private provider details", failed.data)
            history[0]["role"] = "system"
            self.assertEqual(self.client.post(url, json=data).status_code, 400)
