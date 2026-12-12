# Design a practice scenario

AI Dojo teaches people to work with AI. The learner directs an assistant, sees the consequences, revises the request and makes an independent judgment. A good scenario works for someone who has never studied the subject. If solving it requires knowing a particular syntax, supply that expertise through the assistant or simplify the job.

## What the assistant knows

The assistant receives the fictional source and conversation. It does not receive the private brief, future change, reference answer, worked example or coaching criteria. This makes context a real choice for the learner. Never instruct the model to make a mistake. A strong first answer should still leave something meaningful to check.

The separate review request gets the source, brief, follow-up context, checks and conversation. The coach reviews the latest prompt and reply, compares them with earlier attempts and proposes a useful next request. The person using the tool remains responsible for verifying the result, including the coach’s advice.

## Add a scenario

Copy a complete entry in [tasks.yaml](tasks.yaml), for example `meeting-recap`. Restart Flask after editing. The order in the file determines the suggested path.

| Field | What to write |
| --- | --- |
| `id`, `title`, `summary` | A stable URL slug, a short workplace title and a one-line invitation. Use a new ID for a materially different lesson. |
| `skill` | Choose `context`, `verify`, `limits` or `refine`. Pick the main behavior you want people to practice. |
| `level`, `minutes`, `tags` | Beginner or Intermediate, a time estimate and searchable topics. |
| `brief` | Who the learner is helping and the outcome they need. |
| `source_label`, `source` | A short fictional document, message or dataset the learner and assistant can both inspect. |
| `risk` | The specific limitation to watch for in this task. |
| `guide`, `opener` | An invitation to think, plus an editable starting prompt if someone is stuck. |
| `change`, `followup` | A new fact, objection or test revealed after the first reply, plus a possible follow-up. |
| `first`, `revised` | Two illustrative replies to the suggested prompts. The worked example is labeled and separate from real chats. |
| `check`, `reference` | A concrete review question and a source-based way to answer it without trusting the model. |
| `takeaway` | A habit someone can carry into a different job. |
| `template` | A reusable prompt that applies the habit, with brackets for details like [audience] and [source]. |

Use plain text. Quote YAML strings containing a colon followed by a space. Set `visible: false` to withhold a draft.

## Test the learning experience

Run `make test`. Try a short prompt and a detailed one. In both cases check that the next step is useful, the guidance works without subject expertise and the person can challenge the coach. Compare the example with the source. Make sure a learner can complete the exercise using an approved external tool as well as the built-in chat.

[Facilitation guide](docs/team-session.md) · [Setup and privacy](README.md)
