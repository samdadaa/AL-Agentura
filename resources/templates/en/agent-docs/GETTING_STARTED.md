# Getting started for developers — {{PROJECT_NAME}}

These files **prepare an AL / Business Central project for external coding agents**. AL Agentura provides the structure and the Markdown templates, but **runs no AI itself** and does not guarantee that an agent detects the documents automatically. Send the start prompt deliberately in the agent you use.

## Files and their purpose

| File | Use |
| --- | --- |
| `app.json` | Real app configuration; authoritative for ID ranges/dependencies, if present |
| `AGENTS.md` | Binding working rules and limits for agents |
| `TODO.md` | Tickets that can be commissioned individually, with acceptance |
| `docs/PROJECT.md` | Business context, known facts, open information |
| `docs/ARCHITECTURE.md` | Real architecture and data flows |
| `docs/CONVENTIONS.md` | AL conventions, file names, IDs and format |
| `docs/SECURITY.md` | Permissions, secrets, data and environment limits |
| `docs/TESTS.md` | Test strategy, execution and evidence |
| `docs/modules/INDEX.md` | Overview of the modules actually proven |

## The first ten minutes

1. Open the workspace and check the AL Language extension. For a new project verify that `app.json` really exists and is compatible with the intended BC version. Without a valid configuration compiling is not guaranteed.
2. Add verified information to `docs/PROJECT.md`; leave unclear items as **To be checked**.
3. Understand the desired structure profile: type folders (`src/Tables`) or modular (`src/<Module>/Tables`). Do not move existing files automatically.
4. Compare `docs/CONVENTIONS.md` with existing prefixes, ID ranges and naming rules.
5. Open `TODO.md`, pick exactly **one** concrete ticket and commission it explicitly.
6. After the agent's work check the diff, real test results, unknown points and the ticket status.

## Start prompt (any coding agent)

> Read `AGENTS.md` and the project documentation named there. Check `app.json`, the real code and `TODO.md`. Work only on ticket `AL-001` according to the rules. Invent no project facts, overwrite nothing unasked and perform no Git branches/commits/pushes. Document real checks and set the ticket to `In Review` at most.

**For a new feature:** before starting replace `AL-001` with the concrete ticket ID and describe business scenarios, acceptance criteria and the test path in the ticket. Do not let an agent develop without a commissioned ticket.

## Quality before approval

- Was the scope kept? Were only the expected files changed? Are the AL IDs free and within the allowed ranges?
- Can project facts be proven by files? No invented target version, business logic or tests reported as successful?
- Do dependencies, runtime and available extension points match the target version?
- Were existing tests run? If not: why, and which manual check is needed?
- Is there no sensitive information in code, documentation or logs?
- Close the ticket only **after your own check**.

## Problems and remedies

- **Agent ignores rules:** name `AGENTS.md` with its explicit file path in the prompt; check the agent/IDE configuration.
- **Agent invents business logic:** stop, make `TODO.md` precise with real current/target behaviour and examples.
- **Agent moves files:** hold back the change and confirm the existing convention.
- **Build does not work:** check that SDK/AL Language, a real `app.json`, dependencies, symbols and a sandbox exist; claim no successful compile.
- **Test project unclear:** apply the AL-Go app/test separation only if this project is really built that way.

Sources: https://alguidelines.dev/docs/agentic-coding/ and https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/
