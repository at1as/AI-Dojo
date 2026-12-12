.DEFAULT_GOAL := run
.PHONY: help venv install run test freeze fmt lint clean

VENV := .venv
PY := $(VENV)/bin/python
PYTHON ?= python3

help: ## Show available make targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' Makefile | awk 'BEGIN{FS=":.*?## "}{printf "%-15s %s\n", $$1, $$2}'

venv: ## Create a local virtual environment
	@test -x $(PY) || $(PYTHON) -m venv $(VENV)

$(VENV)/.installed: requirements.txt | venv
	$(PY) -m pip install -r requirements.txt
	@touch $@

install: $(VENV)/.installed ## Install the application dependencies

run: install ## Run AI Dojo on localhost
	@$(PY) app.py

test: install ## Run offline tests
	@DOJO_OFFLINE=1 $(PY) -m unittest discover -s tests -v

freeze: venv ## Print the exact versions in this environment
	@$(PY) -m pip freeze

fmt: venv ## Format Python with Black
	@$(PY) -m pip install black
	@$(PY) -m black app.py grading.py tests/test_dojo.py

lint: venv ## Lint Python
	@$(PY) -m pip install flake8
	@$(PY) -m flake8 --max-line-length=110 app.py grading.py tests/test_dojo.py

clean: ## Remove Python caches and the install marker
	rm -rf __pycache__ tests/__pycache__ .pytest_cache .mypy_cache $(VENV)/.installed
