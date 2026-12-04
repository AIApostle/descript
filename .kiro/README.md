# Kiro workspace guidance

This repository uses Kiro-compatible workspace steering under `.kiro/steering/`. Steering is persistent project context, not a build system or a feature specification.

## Steering available

- `product.md`, `tech.md`, and `structure.md` are foundation files marked `inclusion: always`.
- `testing.md` is an auto-included guide for relevant testing requests.
- `design-taste.md` contains the existing design direction. It is not a substitute for each application's product requirements.

Kiro reads workspace steering from `.kiro/steering/`. Keep secrets out of all steering files because they are part of the repository.

## Specs, hooks, and other Kiro features

- **Specs** are feature-scoped requirements, design, and implementation tasks. There are no feature specs or Kiro hooks configured in this repository yet. Start a spec when a feature has a concrete scope and acceptance criteria.
- **Hooks** automate a task in response to configured events. None are configured here; do not add automatic commands without an explicit need and review.
- **MCP servers, custom agents, and skills** extend Kiro's tools or task-specific context. Add them only when a specific workflow needs them.

When requirements are ambiguous, ask the product owner focused questions before drafting a spec or implementing behavior. In particular, do not invent the value, eligibility, or rules for a bonus prize/reward. The requested prize has not been specified yet.

Suggested Kiro prompt for the next product spec:

> Review the existing PRDs, app READMEs, and `.kiro/steering/`. Before drafting a feature spec, ask me focused questions one at a time about missing product decisions and acceptance criteria. Do not assume a bonus-prize amount or eligibility, public deployment URL, or credentials. After I answer, create a Kiro spec with requirements, design, and tasks, then wait for my approval before implementation.

## Official documentation

- [Kiro steering](https://kiro.dev/docs/steering/)
- [Kiro specs](https://kiro.dev/docs/specs/)
- [Kiro hooks](https://kiro.dev/docs/hooks/)
