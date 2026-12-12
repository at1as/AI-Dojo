# Writing an AI Dojo challenge

Start with a mistake someone could make at work. Give the learner enough context to catch it. Finish with one habit they can use on a different problem.

## Add a prompt choice

Append an entry to [tasks.yaml](tasks.yaml). The order of entries determines the order of practice. Keep IDs stable because they appear in links and browser storage. Choose a new ID if a revision changes the answer. Set `visible: false` to hide a draft.

```yaml
- id: choose-a-migration-plan
  title: A migration plan
  summary: Get a plan that leaves room to roll back a risky upgrade.
  difficulty: Medium
  minutes: 3
  tags: [Planning, Data quality]
  grading: select-prompt
  description: A team has a two-hour maintenance window and must be able to restore the previous format.
  prompt_a: Plan the migration in stages. For each stage, give a time estimate, a check and a rollback trigger. Flag any unknown durations.
  prompt_b: Write a detailed two-hour migration schedule. Include owners, start times and a final check that all records transferred.
  correct_answer: a
  examples:
    - Time a restore on a copy first. Measure the latest safe rollback point before scheduling the cutover.
    - Export at 09:00, convert at 09:30, import at 10:00 and compare row counts at 10:55.
  explanation: A asks how the team would recover. B fills the entire window before checking the result.
  hint: Imagine the last check fails with five minutes left.
  takeaway: Plan the exit before committing to a cutover time.
```

Make both prompts plausible. Include an example response for each in A/B order. These are illustrative excerpts authored alongside the challenge. Keep explanations tied to the situation in the brief.

## Other formats

The common fields are `id`, `title`, `summary`, `difficulty`, `minutes`, `tags`, `grading`, `description`, `hint` and `takeaway`. Use plain text and choose Easy, Medium or Hard. The catalog search covers titles, summaries, formats, difficulties and tags.

### Fact checks

Use `grading: review`. Supply a short `source_label`, a multiline `source` and four `claims`. Give each claim a `text`, a Boolean `supported` and a `reason` that points to the evidence. Include at least one unsupported claim. The learner flags the unsupported claims. Each correct judgment adds a point to the starting score of one.

### SQL labs

Use `grading: sql`. Study `sql-autograded` for an example.

- Put small CSV files under `static/data/` and list them in `files` relative to `static/`. A file named `users.csv` creates the table `users`. Columns containing only integer values are stored as integers. Other columns are text.
- Set `columns` to the required output names, in order. Provide a plausible but flawed `starter` query and a working `solution`. The grader compares rows as multisets, preserving duplicates and ignoring row order.
- Add `extra_rows` keyed by table name. The grader appends these rows to the original tables for a second run. Use an edge case that breaks a shortcut and explain the issue in `edge`.
- Use a single SQLite SELECT and keep outputs under 50 rows. The preview shows up to ten rows. The [grader](grading.py) limits query operations and functions for these small exercises.

### API lab

The `yaml` format loads its starter from the first entry in `files`. Its checks are specific to the bundled inline `/users` contract. To target another contract, extend the checks in [grading.py](grading.py), the checklist in [task.html](templates/task.html) and the tests together.

## Before submitting

Restart Flask after changing the catalog. Run `make test`, open the challenge, try the most tempting wrong answer and then solve it. Check that the hint gives a useful next step, the explanation identifies the error and a retry preserves the learner’s work where appropriate. Use fictional inputs. All files in `static/` are public to anyone who can reach the app.
