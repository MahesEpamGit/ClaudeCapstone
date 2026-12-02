# CLAUDE.md - Automatic Agentic SDLC & Doc Sync Orchestrator

## 🚀 Automatic Trigger
When a user provides a user story (e.g., starting with "As a user" or "User Story:"), you must **IMMEDIATELY** and **AUTOMATICALLY** execute `.claude/agents/orchestrator_agent.md` without needing any extra commands.

## 📋 Execution Protocol
1. Read `.claude/agents/orchestrator_agent.md` and follow its sequential execution protocol (Agents 01 to 08).
2. Ensure **Automated Documentation Sync** is active: if any code changes occur in `src/`, automatically update the corresponding markdown files in `artifacts/`.
3. Generate all 8 markdown artifacts in `artifacts/run_TIMESTAMP/`.
4. Generate the full-stack application code in `src/` and test suite in `tests/`.
5. Automatically initialize git, commit, push to GitHub, and create a Pull Request using `gh pr create` with the generated PR description.
