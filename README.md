# AI Dojo

Practice the parts of working with AI that still need your judgment. Which prompt will help a VP make a decision? Did the model turn a suggestion into a promise? Why did a perfectly legal SQL query lose a customer?

AI Dojo has **18 short challenges** with hints, immediate feedback and unlimited retries. Every challenge works locally without an account or API key.

![The AI Dojo practice library with prompt choice, fact check and SQL challenges](docs/library.webp)

## Run locally

With Python 3.9+ and Make installed, run these commands.

```sh
git clone https://github.com/at1as/AI-Dojo.git
cd AI-Dojo
make run
```

Open [AI Dojo on localhost](http://127.0.0.1:5001/). The first run creates a virtual environment and installs the dependencies. Later runs reuse it. Set `PORT` to change the port.

<details>
<summary>Run without Make</summary>

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python app.py
```

On Windows use `py` for the first command and `.venv\Scripts\python.exe` for the other two.

</details>

## Try a ten-minute session

| Challenge | What to try | Time |
| --- | --- | --- |
| The executive summary | Choose between two prompts. Read both sample responses to see how the framing changes the result. | 2 min |
| Spot the hallucinations | Compare release notes with an engineering changelog. Flag unsupported claims and check the reasoning for each one. | 3 min |
| Customer spending | Run the starter query and find the missing customer. Fix the join, then see whether the query works when two users share a name. | 5 min |

The library also includes an OpenAPI repair lab. Its four checks cover the specific contract in the exercise. Use a full OpenAPI validator for a general review.

Bookmark a challenge to come back to it, or use **Continue practice** to resume an unfinished attempt. **My progress** tracks best scores and exports a Markdown report. A challenge counts as solved at 5/5. The **Field guide** has five prompts to adapt for your own work.

[See SQL feedback](docs/sql.webp) · [See the mobile layout](docs/mobile.webp)

## Optional AI coach

The SQL and API labs can connect to OpenAI or Azure OpenAI for a conversation about your approach. To enable the coach, copy [.env.example](.env.example) to `.env` and configure one provider. Restart the server after editing.

| Provider | Configuration |
| --- | --- |
| OpenAI | Set `OPENAI_API_KEY` and optionally `OPENAI_MODEL`. |
| Azure OpenAI | Set `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_DEPLOYMENT_NAME` and a compatible `AZURE_OPENAI_API_VERSION`. |

Only **Send** in the coach sends messages, the lab context and any attached draft to your provider. Provider charges may apply. Grading always runs locally. Use `DOJO_OFFLINE=1 make run` to disable the coach even with credentials configured.

## What gets saved

The browser stores bookmarks, drafts, attempt counts, best scores and the latest graded answers in local storage. They stay on that browser and origin. Export a coach conversation before leaving the page if you want to keep it. If you used the original edition, you can download its grades separately from **My progress**.

This is a local practice app. Keep it on localhost. A shared deployment would need separate controls for access, provider usage and isolation of submitted queries.

## Contribute

The app uses Flask, Jinja, vanilla JavaScript and SQLite. There is no front-end build. To add a challenge, edit [tasks.yaml](tasks.yaml) and follow the [authoring guide](spec.md).

```sh
make test                 # Flask and grading tests, no credentials needed
npm ci --prefix tests     # Optional browser checks require Node 20+ and Google Chrome
npm test --prefix tests   # Starts an isolated local server and uses a fresh profile
```

Read [why Jason built AI Dojo](https://www.jasonwillems.com/ai/llm/2025/09/28/Introducing-AI-Dojo/) and [his notes on coding with AI](https://www.jasonwillems.com/ai/llm/2025/08/01/Vibe-Coding/).

MIT · [Artwork and font credits](docs/artwork.md)
