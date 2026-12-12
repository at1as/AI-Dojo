import os
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify, redirect, render_template, request, url_for
import yaml

from practice import assistant_messages, coach_messages, parse_feedback, validate_history

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env")
app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 256 * 1024

SKILLS = {
    "context": {"label": "Give context", "icon": "messages"},
    "verify": {"label": "Check claims", "icon": "scan"},
    "limits": {"label": "Set limits", "icon": "braces"},
    "refine": {"label": "Follow up", "icon": "again"},
}

# Keep useful links from the earlier editions, without reusing the old grades.
PREVIOUS = {
    "select-the-better-prompt-project-summary": "one-minute-update",
    "review-meeting": "meeting-recap",
    "review-release-notes": "speed-claim",
    "review-benchmark": "speed-claim",
    "review-survey": "survey-summary",
    "review-extraction": "messy-record",
    "select-the-better-prompt-multi-step-analysis": "sales-story",
    "sql-autograded": "customer-report",
    "sql-advanced-monthly-orders": "customer-report",
}


def load_tasks():
    visible = {}
    for item in yaml.safe_load((ROOT / "tasks.yaml").read_text(encoding="utf-8")):
        if not item.get("visible", True):
            continue
        task_id = item["id"]
        if task_id in visible or item["skill"] not in SKILLS:
            raise ValueError(f"Invalid or duplicate scenario: {task_id}")
        visible[task_id] = item
    return visible


tasks = load_tasks()
catalog = [{"id": t["id"], "title": t["title"], "kind": t["skill"]} for t in tasks.values()]


def configure_provider():
    if os.getenv("DOJO_OFFLINE") == "1":
        return None, None, None
    endpoint = os.getenv("AZURE_OPENAI_ENDPOINT")
    key = os.getenv("AZURE_OPENAI_API_KEY" if endpoint else "OPENAI_API_KEY")
    if not key:
        return None, None, None

    from openai import AzureOpenAI, OpenAI
    options = dict(api_key=key, timeout=30, max_retries=0)
    if endpoint:
        client = AzureOpenAI(
            azure_endpoint=endpoint,
            api_version=os.getenv("AZURE_OPENAI_API_VERSION") or "2024-02-15-preview",
            **options,
        )
        return client, os.getenv("AZURE_OPENAI_DEPLOYMENT_NAME") or "gpt-4o-mini", "Azure OpenAI"
    return OpenAI(**options), os.getenv("OPENAI_MODEL") or "gpt-4o-mini", "OpenAI"


client, model_name, provider = configure_provider()


@app.context_processor
def site():
    return dict(catalog=catalog, skills=SKILLS)


@app.get("/")
def index():
    tags = sorted({tag for item in tasks.values() for tag in item["tags"]})
    return render_template("index.html", tasks=tasks.values(), tags=tags,
                           saved=request.args.get("saved") == "1")


@app.get("/progress")
def progress():
    return render_template("progress.html", prompts={k: t["template"] for k, t in tasks.items()})


@app.get("/guide")
def guide():
    return render_template("guide.html")


@app.get("/teams")
def teams():
    return render_template("teams.html", tasks=tasks.values())


@app.get("/task/<task_id>")
def task(task_id):
    item = tasks.get(task_id)
    if not item:
        if PREVIOUS.get(task_id) in tasks:
            return redirect(url_for("task", task_id=PREVIOUS[task_id]))
        return render_template("missing.html"), 404
    return render_template("task.html", task=item, provider=provider)


@app.errorhandler(413)
def too_large(error):
    return jsonify(error="This conversation is too long. Shorten the last reply or start again."), 413


@app.post("/api/chat/<task_id>")
def chat(task_id):
    return respond(task_id, review=False)


@app.post("/api/review/<task_id>")
def review(task_id):
    return respond(task_id, review=True)


def respond(task_id, *, review):
    item = tasks.get(task_id)
    if not item:
        return jsonify(error="Scenario not found."), 404
    if client is None:
        return jsonify(error="No provider is configured. Use your own AI tool and self-review."), 503
    try:
        history = validate_history(request.get_json(silent=True), review=review)
    except ValueError as error:
        return jsonify(error=str(error)), 400

    messages = coach_messages(item, history) if review else assistant_messages(item, history)
    try:
        response = client.chat.completions.create(model=model_name, messages=messages)
        text = response.choices[0].message.content
        if review:
            return jsonify(parse_feedback(text, len(history) // 2))
        if text and 0 < len(text.strip()) <= 8000:
            return jsonify(reply=text.strip())
        return jsonify(error="No usable reply. Ask for a shorter response and try again."), 502
    except Exception as error:
        app.logger.warning("AI request failed (%s)", type(error).__name__)
        if review:
            return jsonify(error="Feedback unavailable. Try again or choose self-review."), 502
        return jsonify(error="No reply from the provider. Retry or switch to your own AI tool."), 502


if __name__ == "__main__":
    app.run(port=int(os.getenv("PORT", "5001")))
