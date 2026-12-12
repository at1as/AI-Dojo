"""Local checks. Only the lab submissions reach an interpreter (SQLite or YAML)."""

from collections import Counter
from contextlib import closing
import csv
from pathlib import Path
import sqlite3

import yaml

STATIC = Path(__file__).parent / "static"


def load_table(filename):
    with (STATIC / filename).open(encoding="utf-8", newline="") as file:
        header, *rows = csv.reader(file)
    return {"name": Path(filename).stem, "columns": header, "rows": rows}


def grade_choice(task, answer):
    if answer not in ("a", "b"):
        raise ValueError("Choose one of the two prompts.")
    correct = task["correct_answer"]
    return dict(score=5 if answer == correct else 1, correct=correct,
                feedback=task["explanation"], examples=task.get("examples"))


def grade_review(task, flags):
    claims = task["claims"]
    if (not isinstance(flags, list) or not flags or
            any(type(i) is not int or not 0 <= i < len(claims) for i in flags)):
        raise ValueError("Select the claims you would flag.")
    checks = [
        {"flag": not claim["supported"], "reason": claim["reason"]}
        for claim in claims
    ]
    count = sum((i in flags) == check["flag"] for i, check in enumerate(checks))
    return dict(score=1 + 4 * count // len(claims), checks=checks,
                feedback=f"You assessed {count} of {len(claims)} claims correctly.")


# A small allowlist is plenty for these aggregation exercises. Limit work even
# for read-only queries, which can otherwise produce enormous intermediate sets.
FUNCTIONS = {
    "abs", "avg", "cast", "coalesce", "count", "date", "ifnull", "instr",
    "length", "like", "lower", "max", "min", "nullif", "round", "strftime",
    "substr", "substring", "sum", "total", "trim", "upper",
}


def _authorize(action, arg1, arg2, database, source):
    if action in (sqlite3.SQLITE_SELECT, sqlite3.SQLITE_READ):
        return sqlite3.SQLITE_OK
    if action == sqlite3.SQLITE_FUNCTION and arg2 in FUNCTIONS:
        return sqlite3.SQLITE_OK
    return sqlite3.SQLITE_DENY


def _populate(db, task, extra):
    for table in task["tables"]:
        name, columns, rows = table["name"], table["columns"], table["rows"]
        # Infer integer columns from the bundled lab CSVs.
        fields = []
        for key, values in zip(columns, zip(*rows)):
            kind = "INTEGER" if all(v.lstrip("-").isdigit() for v in values) else "TEXT"
            fields.append(f'"{key}" {kind}')
        db.execute(f'CREATE TABLE "{name}" ({", ".join(fields)})')
        additions = task["extra_rows"].get(name, []) if extra else []
        db.executemany(f'INSERT INTO "{name}" VALUES ({",".join("?" for _ in columns)})',
                       rows + additions)


def _execute(task, query, extra=False):
    with closing(sqlite3.connect(":memory:", cached_statements=0)) as db:
        _populate(db, task, extra)
        expected = db.execute(task["solution"]).fetchall()
        db.execute("PRAGMA query_only=ON")
        if hasattr(db, "setlimit"):
            db.setlimit(sqlite3.SQLITE_LIMIT_LENGTH, 32768)
            db.setlimit(sqlite3.SQLITE_LIMIT_COLUMN, 32)
            db.setlimit(sqlite3.SQLITE_LIMIT_COMPOUND_SELECT, 8)
            db.setlimit(sqlite3.SQLITE_LIMIT_EXPR_DEPTH, 40)
        db.set_authorizer(_authorize)
        db.set_progress_handler(lambda: 1, 100_000)
        cursor = db.execute(query)
        if not cursor.description:
            raise ValueError("Enter one SQLite SELECT statement.")
        columns = [column[0] for column in cursor.description]
        rows = cursor.fetchmany(51)
        return columns, rows, expected


def _unmatched(rows, other_rows):
    """Return row positions including only the excess copies of duplicates."""
    available = Counter(other_rows)
    positions = []
    for index, row in enumerate(rows):
        if available[row]:
            available[row] -= 1
        else:
            positions.append(index)
    return positions


def grade_sql_query(query, task):
    if not isinstance(query, str) or not query.strip():
        raise ValueError("Enter a SQL query.")
    if len(query) > 4096:
        raise ValueError("Keep the query under 4,096 characters.")

    try:
        columns, rows, expected = _execute(task, query)
        # BLOBs and non-finite numbers do not have a portable JSON encoding.
        preview = {
            "columns": [key[:80] for key in columns[:12]],
            "rows": [[str(v)[:100] if v is not None else None for v in row[:12]]
                     for row in rows[:10]],
        }
        if columns != task["columns"]:
            feedback = "Use these column names in order: " + ", ".join(task["columns"]) + "."
            return dict(score=2, feedback=feedback, preview=preview)
        if Counter(rows) != Counter(expected):
            missing = _unmatched(expected, rows)
            extra = _unmatched(rows, expected)
            differences = []
            for count, kind in [(len(missing), "missing"), (len(extra), "extra")]:
                if count:
                    differences.append(f"{count} {kind} row{'s' if count > 1 else ''}")
            return dict(
                score=3, preview=preview, expected=expected, missing=missing, extra=extra,
                feedback="Your result has " + " and ".join(differences) +
                         ". Row order doesn’t matter, but duplicates do.",
            )
        _, more_rows, more_expected = _execute(task, query, extra=True)
        if Counter(more_rows) != Counter(more_expected):
            return dict(score=4, preview=preview, feedback=(
                "The sample matches, but the second dataset differs. " + task["edge"]
            ))
        return dict(score=5, preview=preview,
                    feedback="Your query returns the right columns and rows on both datasets.")
    except (sqlite3.Error, sqlite3.Warning, UnicodeError) as error:
        message = str(error)
        if "interrupt" in message:
            message = "This query exceeded the work limit. Check your joins."
        elif "authorized" in message or "prohibited" in message:
            message = "Use a read-only SELECT with basic SQLite functions."
        return dict(score=1, feedback=f"SQLite: {message[:240]}")


class ContractLoader(yaml.SafeLoader):
    """The lab uses inline schemas. Reject aliases and ambiguous duplicate keys."""

    def compose_node(self, parent, index):
        if self.check_event(yaml.AliasEvent):
            raise yaml.YAMLError("Use inline values instead of aliases.")
        return super().compose_node(parent, index)

    def construct_mapping(self, node, deep=False):
        mapping = super().construct_mapping(node, deep)
        if len(mapping) != len(node.value):
            raise yaml.YAMLError("Remove duplicate keys.")
        return mapping


def _at(value, *path):
    for key in path:
        if not isinstance(value, dict):
            return None
        value = value.get(key)
    return value


def grade_yaml_spec(spec):
    """Check the advertised /users contract, not arbitrary OpenAPI documents."""
    if not isinstance(spec, str) or not spec.strip() or len(spec) > 12_000:
        raise ValueError("Enter a YAML document of up to 12,000 characters.")
    try:
        doc = yaml.load(spec, Loader=ContractLoader)
    except (yaml.YAMLError, RecursionError, ValueError, OverflowError) as error:
        return dict(score=1, feedback=f"Check your YAML. {str(error)[:280]}")

    users = _at(doc, "paths", "/users")
    get = _at(users, "get", "responses", "200")
    schema = _at(get, "content", "application/json", "schema")
    body = _at(users, "post", "requestBody")
    created = _at(users, "post", "responses", "201")
    checks = [
        (_at(doc, "openapi") == "3.0.3" and _at(doc, "info", "title") == "Users API"
         and _at(doc, "info", "version") == "1.0.0",
         "Keep OpenAPI 3.0.3 and the original API title and version."),
        (_at(get, "description") == "Usernames" and _at(schema, "type") == "array"
         and _at(schema, "items", "type") == "string",
         "GET '200' describes Usernames as a JSON array with string items."),
        (_at(body, "required") is True and
         _at(body, "content", "application/json", "schema", "type") == "string",
         "POST requires a requestBody with an application/json string schema."),
        (_at(created, "description") == "User created",
         "POST documents '201' with the description User created."),
    ]
    passed = sum(ok for ok, _ in checks)
    return dict(score=1 + passed, feedback=f"{passed} of 4 contract checks passed.",
                checks=[dict(ok=ok, reason=reason) for ok, reason in checks])


def grade_submission(task, data):
    kind = task["grading"]
    if kind == "select-prompt":
        result = grade_choice(task, data.get("answer"))
    elif kind == "review":
        result = grade_review(task, data.get("flags"))
    elif kind == "sql":
        result = grade_sql_query(data.get("query"), task)
        result["solution"] = task["solution"]
    elif kind == "yaml":
        result = grade_yaml_spec(data.get("spec"))
    else:
        raise ValueError("Unknown challenge format.")
    return dict(result, takeaway=task["takeaway"])
