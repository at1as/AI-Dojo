# AI Dojo

**AI Dojo helps teams learn to work with AI through guided conversations.** Giving everyone access to a model is easy. Teaching people how much context to share, when to challenge a confident answer and how to decide whether a draft is safe to use takes practice.

Each scenario gives you a familiar job, fictional source material and an AI assistant. You write the prompts. A separate coach reviews how you steered the conversation. The point is to develop judgment you can use on tomorrow’s work. No coding experience is needed.

![AI Dojo practice library](docs/library.webp)

## What a practice session feels like

Imagine a teammate said, “If legal approves, I can send it Friday.” You ask AI for action items. The recap says, “Ari will send it Friday.”

1. **Ask.** Give the assistant your audience and desired outcome. It sees the source material. It only knows your goals if you explain them.
2. **Follow up.** Read the draft. Ask the assistant to quote the evidence for each commitment and separate tentative plans. If the first answer was good, test whether it holds up when the context changes.
3. **Review.** Get feedback on your actual prompts. Compare the reply with the original wording yourself. Record one check or change you would make before sharing it.

A fluent draft can hide a mistake. Even the coach can miss a conditional promise under a heading like “Confirmed actions.” Each scenario includes a separate reference that you can use to check both the draft and the feedback. Progress records what people practiced and what they learned.

[See a conversation](docs/conversation.webp) · [Mobile preview](docs/mobile.webp) · [Run a team session](docs/team-session.md)

## Run locally

Use Python 3.9+ and Make.

```sh
git clone https://github.com/at1as/AI-Dojo.git
cd AI-Dojo
make run
```

Open [AI Dojo on localhost](http://127.0.0.1:5001/). The first run creates a virtual environment and installs dependencies. Set `PORT` to change the port.

<details>
<summary>Run without Make</summary>

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python app.py
```

On Windows use `py` for the first command and `.venv\Scripts\python.exe` for the other two.

</details>

## Choose how to work with AI

**Built-in chat and feedback.** Copy [.env.example](.env.example) to `.env` if you don’t already have one. Configure one provider and restart Flask. The assistant and the coach use separate requests to the configured model. The coach gets the learning goal and transcript so it can comment on how you worked.

| Provider | Configuration |
| --- | --- |
| OpenAI | Set `OPENAI_API_KEY` and optionally `OPENAI_MODEL`. |
| Azure OpenAI | Set `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_DEPLOYMENT_NAME` and a compatible `AZURE_OPENAI_API_VERSION`. |

**Your organization’s AI tool.** Without a key, use the copy-and-paste workflow. Copy the source and your prompt, paste the answer back, then follow up in the same chat. The self-review uses the original evidence and an authored example. You can also read a worked conversation without using a model. Use `DOJO_OFFLINE=1 make run` to disable provider calls from the app.

## For facilitators

Open [For teams](docs/teams.webp) to choose a scenario, copy a participant brief and download a tailored plan. Start with [the 20-minute workshop](docs/team-session.md). Have pairs try the same situation with different prompts. Discuss which details they supplied, what changed after the follow-up and where a person still had to check the source. Each completed scenario gives people a reusable prompt template to adapt to their own jobs.

## Data and privacy

Use the supplied fictional material. Built-in chat sends the source and conversation to the configured provider when you send a message. AI feedback also shares the scenario and review guidance. Provider charges and policies apply. If you copy text into another tool, that tool receives whatever you paste.

This is a local practice app. Conversations, drafts, feedback, notes and bookmarks are saved in browser storage on this device. The journal export contains your notes and the reusable templates. Full transcript export is separate. There is no team dashboard or automatic sharing. Before a shared deployment, add authentication, access controls, usage limits and a retention policy.

## Contribute

The app uses Flask, Jinja and vanilla JavaScript. See [how to write a scenario](spec.md) and [the scenario library](tasks.yaml).

```sh
make test                 # Flask and model integration tests with test doubles
npm ci --prefix tests     # Browser checks use Node 20+ and Google Chrome
npm test --prefix tests   # Starts an isolated local server with no live provider
```

Read [why Jason built AI Dojo](https://www.jasonwillems.com/ai/llm/2025/09/28/Introducing-AI-Dojo/) and [his notes on coding with AI](https://www.jasonwillems.com/ai/llm/2025/08/01/Vibe-Coding/).

MIT · [Artwork and font credits](docs/artwork.md)
