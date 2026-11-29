---
name: superpowers
version: 1.0.0
description: Obra Superpowers engineering skills suite installed for Nexus AI Agent Builder — structured brainstorming, planning, TDD, systematic debugging, parallel subagent orchestration, code review, and verification-before-completion workflows.
---

# Superpowers Skills Pack (Installed)

This workspace has the complete **Superpowers** engineering methodology installed for agent execution and conceptualization inside Nexus AI.

## Bootstrap Rule (`using-superpowers`)
Before writing code, proposing architecture, or claiming completion, check whether any installed Superpowers skill applies. If there is even a small chance a skill applies, invoke it and follow its hard gates verbatim.

## Installed Skills Catalog (14)

### Workflow & Planning
1. **`using-superpowers`** (`/superpowers`) — Meta-protocol enforcing skill discovery and invocation before taking action.
2. **`brainstorming`** (`/brainstorming`) — Explores intent, constraints, trade-offs, and architecture before planning or implementation. Produces a validated design specification.
3. **`writing-plans`** (`/writing-plans`) — Converts an approved design spec into a bite-sized, file-exact implementation roadmap with verification commands.
4. **`executing-plans`** (`/executing-plans`) — Steps through an approved plan in controlled batches with checkpoint verification.

### Engineering Discipline
5. **`test-driven-development`** (`/tdd`) — Enforces RED → GREEN → REFACTOR: write a failing test first, implement minimal passing code, then refactor.
6. **`systematic-debugging`** (`/debug`) — 4-phase root-cause investigation (Reproduce & Evidence → Pattern Analysis → Single Hypothesis Test → Verified Fix). Never guess-patch.
7. **`using-git-worktrees`** (`/worktree`) — Isolates feature work into clean git worktrees with verified baseline tests.
8. **`finishing-a-development-branch`** (`/finish-branch`) — Runs final verification, checks diff cleanliness, and prepares merge/PR handoff.

### Quality & Verification
9. **`verification-before-completion`** (`/verify`) — Hard gate: never claim "fixed", "passing", or "complete" without running and reading fresh verification output.
10. **`requesting-code-review`** (`/review-request`) — Prepares scoped diff context and architecture checklist for systematic code review.
11. **`receiving-code-review`** (`/review-receive`) — Evaluates feedback with technical rigor, verifying claims against code before applying changes.

### Multi-Agent Orchestration & Authoring
12. **`subagent-driven-development`** (`/subagents`) — Dispatches freshly scoped subagents per task with two-stage spec-compliance + code-quality review.
13. **`dispatching-parallel-agents`** (`/parallel`) — Splits independent failures or workstreams across concurrent specialized agents.
14. **`writing-skills`** (`/write-skill`) — Authors and validates new reusable `SKILL.md` modules with explicit triggers, anti-patterns, and verification criteria.
