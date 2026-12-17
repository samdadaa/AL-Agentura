<div align="center">

**English** · [Deutsch](https://github.com/samdadaa/al-agentura/blob/HEAD/README.de.md)

<img src="https://github.com/samdadaa/al-agentura/raw/HEAD/assets/Logo.png" alt="AL Agentura Logo" width="160">

# AL Agentura

![Version](https://img.shields.io/badge/version-2.2.0-0A9E91?style=flat-square)
![VS Code](https://img.shields.io/badge/VS%20Code-%E2%89%A5%201.90-007ACC?style=flat-square)
![Business Central](https://img.shields.io/badge/Dynamics%20365-Business%20Central-1D2470?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-2EA043?style=flat-square)

**From ticket to reviewed AL code: project structure, focused context, agent handover and quality gates for Microsoft Dynamics 365 Business Central, inside VS Code.**

</div>

## Why AL Agentura?

A coding agent works well only if the project tells it where things belong, which rules apply, what the task is and how to check the result. Without that, you explain the same things in every session, the agent reads far more than it needs, and you cannot easily see what was verified.

AL Agentura puts this preparation into your AL project and keeps it usable:

| Your benefit | How |
| --- | --- |
| **Less manual preparation** | structure, AL standards, agent instructions, ticket files and automatic checks are generated after a preview |
| **Faster agent onboarding in existing projects** | your project is analysed locally; a module index and a list of gaps show the agent where it stands |
| **Context that matches the ticket** | the context package names the rules, documents, objects and entry points that belong to the ticket |
| **Less unnecessary reading** | documents are referenced instead of copied and repeated sections appear once, which can lower token use |
| **Traceable agent tasks** | tickets with requirements, test checklist, acceptance and evidence in a plain Markdown file |
| **No copy and paste** | tickets go from the list straight into a new agent session |
| **Consistent AL standards** | a versioned rule library in every project, usable offline |
| **Checks that adapt to the change** | quality gates judge what the ticket changed and record the evidence |
| **Safe on grown projects** | existing files are not overwritten; you see every change first |

The extension contains **no AI**, needs **no account**, has **no telemetry** and starts **no server of its own**. The analysis runs locally. Text leaves your machine only through the agent you choose.

## How you work with it

| Step | What happens | Who |
| --- | --- | --- |
| **1. Prepare the project** | folders, rules, agent instructions and checks are added to your AL project | AL Agentura, after your confirmation |
| **2. Describe the task** | you create a ticket with title and requirements | you |
| **3. Hand it to the agent** | AL Agentura collects what belongs to this task and opens a new agent session | AL Agentura, on your click |
| **4. Implement** | code, tests and documentation | your coding agent |
| **5. Check** | automatic checks run and the result is recorded | you or the agent |
| **6. Approve** | you look at the result and set the ticket to *Done* | you |

## Quick start: new AL project

Requirements: VS Code 1.90 or newer and Microsoft's **AL Language** extension. Running the checks on the command line also needs Node.js 20 or newer.

1. **Create the AL project** with Microsoft's **AL: Go!** (`Cmd/Ctrl + Shift + P`). AL Agentura does not create the app itself. If you want a separate test app, give `<ProjectName>/App` as the path, so that the test app can be created next to the app.
2. Click the **AL Agentura** icon in the Activity Bar → **Complete project**. Choose project type, modules and capabilities, check the preview, confirm **Create missing files**.
3. **AL: Download symbols** for each app, then **Check readiness**.
4. **New Ticket**: enter title and requirements.
5. In **Ticket Management**, tick the ticket and choose **Send to Agent**.
6. Run **Quality Gates**, review the result and set the status.

## Quick start: existing AL project

1. Open the folder of your AL app (the one with `app.json`) in VS Code.
2. **Complete project** adds only what is missing. Existing files stay byte-identical, an existing `AGENTS.md` is only extended by a marked block, and your `app.json` and `launch.json` are not changed.
3. Read `docs/GAPS.md` and the module index. Business knowledge is not invented; fill it in yourself or let your agent do it and check the result.
4. Later, **Improve project** adds further capabilities, modules or agent adapters.
5. Continue with a ticket as above.

## Features

### Set up and extend your project

- **Complete project:** a guided panel for project type (*Standard*, *Modular* or *Custom*), modules, object types, capabilities, project intake and test app, followed by a preview, the run and the result.
- **Optional capabilities:** JavaScript ControlAddIn with a complete starter and interface checks, API, reports, translations, background processes, separate test app, UI tests, test data strategy, CI example, automatic checks.
- **Workspace setup:** a `*.code-workspace` with app, test app and project files.
- **Agent files:** `AGENTS.md`, `GETTING_STARTED.md`, initialisation notes and optional adapters for Claude Code (`CLAUDE.md`) and GitHub Copilot.
- **Check readiness:** what is missing before the first build (project, AL Language, configuration, connection, symbols, compiler, .NET), with the next step as a button.
- **Improve project:** findings with reasons, then additive upgrades for existing projects.
- **AL engineering standards:** style, naming, architecture, performance, events, errors, testing, security, upgrade, translations, analyzers and integration. Each rule is marked as platform rule, recommendation or convention.
- **Multi-app:** app and test app, monorepos with shared rules and several ticket files.

### Manage tickets

- One form for new tickets; only title and requirements are mandatory. Number, date, status, test checklist and approval checklist are generated to fit the project.
- List with search, filters (status, priority, date), progress and direct status change; delete after a confirmation.
- Detail view with checkboxes; changes made by agents, Git or the editor appear automatically, and conflicting edits are never overwritten silently.
- Local numbering or external numbers (for example from Azure DevOps).
- **Contradictions:** they are pointed out, such as *Done* with open acceptance items, two evidence sections in one ticket, or a ticked compile item without evidence. Nothing is changed automatically.
- The ticket file is the only data source, in plain Markdown, readable without the extension.

### Context that fits the task

Instead of handing the agent the whole project, AL Agentura builds a **context package** for each ticket. You can read and copy it first.

- It names only the rules, documents, objects and files that fit the task.
- It considers the kind of task, for example documentation only or a change without user interface.
- It follows the status: an open ticket is implemented, a ticket in review is checked, not rebuilt.
- If something necessary is missing, such as symbols or a test app, the package says so.
- With **AL Language** installed it also finds related places, such as callers, event subscribers and tests.

### Send tickets to your agent

Tick tickets in **Ticket Management** and choose **Send to Agent**. If tickets depend on each other, the order is respected.

| Agent | Behaviour | Requirement |
| --- | --- | --- |
| **Codex** (OpenAI) | starts by itself | extension installed |
| **GitHub Copilot** | starts by itself | signed in, VS Code 1.102 or newer |
| **Claude Code** | prepares the input; you press Enter | extension installed |

With other agents you copy the task. Only you or the agent change the ticket status.

### Automatic checks (quality gates)

- Files, object IDs and names, symbols, compilation, analyzers, tests and your project's own commands are checked.
- **Matching the change:** when the agent records the starting state before working, only the checks that fit the ticket's changes are run. Earlier uncommitted changes are kept apart. You do not have to commit in between.
- **Clear results:** passed, failed, blocked (for example because a tool is missing) or not applicable. What was not checked never counts as passed.
- Usable in VS Code, on the command line and in CI.

### Keep the project up to date

- **Check context state:** finds outdated generated documentation and context packages; a status bar hint appears in single-folder workspaces.
- **Safe updates:** only unchanged generated files are updated, after selection, comparison and confirmation, with a log. Files you edited are protected.
- **Updating the checks** follows the same rule; your own checks, commands and tests are kept.
- **Languages:** German or English user interface, following the VS Code display language. A project keeps the language of its documents and tickets when a colleague uses another display language.

## What is added to your project

| File or folder | Purpose |
| --- | --- |
| `AGENTS.md` | entry point and working rules for coding agents |
| `TODO.md` | tickets |
| `GETTING_STARTED.md`, `AGENT_INITIALIZATION.md` | copy prompt and detected project state |
| `docs/` | project, architecture, conventions, quality, AL rules, module index, gaps |
| `al-agentura.json` | project specification: modules, capabilities, language |
| `harness/` | the automatic checks and their settings |
| `Test/`, `*.code-workspace` | test app and workspace (if chosen) |

Which files are created depends on your choices; the preview shows them beforehand.

## Commands and settings

| Command | Purpose |
| --- | --- |
| **AL Agent: Start** | open the AL Agentura side bar |
| **AL Agent: Complete AL Project** | add structure, rules and checks |
| **AL Agent: Check Readiness** | what is missing before development |
| **AL Agent: Improve Project** | add capabilities, modules, adapters |
| **AL Agent: New Ticket** | create a ticket |
| **AL Agent: Ticket Management** | edit tickets and send them to an agent |
| **AL Agent: Create Context Package** | context or prompt for tickets |
| **AL Agent: Check Context Drift** | find and update outdated documentation |
| **AL Agent: Run Quality Gates** | run the checks |

| Setting | Default | Effect |
| --- | --- | --- |
| `alAgentura.context.budgetCharacters` | 60000 | budget for context packages; required rules are never shortened |
| `alAgentura.context.watchDrift` | on | status bar hint for outdated documentation |
| `alAgentura.tickets.file` | `TODO.md` | ticket file relative to the opened folder |
| `alAgentura.tickets.prefix` | empty | prefix of new ticket numbers |
| `alAgentura.tickets.numbering` | `local` | `local` or `external` |

## Safety

- Writing happens only in local folders, after preview and consent.
- In Restricted Mode no program is run and nothing is handed to an agent.
- Quality gates run project commands only after confirmation, without a shell. Confirm only for projects you trust.
- No telemetry and no network access of its own.

## Good to know

- **Read the context package.** The kind of task is recognised from keywords. With unusual wording there may be too many or too few rules and checklist items.
- **Download symbols.** Without symbols and AL Language, AL Agentura finds fewer matching places.
- **Tickets not written in English:** name the AL objects, then the package is more precise.
- **Permissions:** AL Agentura tells the agent to stay inside the project but cannot lock it in. Use your agent's permissions for that.
- **In a team:** use the same version. Versions before 2.2.0 cannot read newly created projects.

## Troubleshooting

| Message | Cause and step |
| --- | --- |
| No app.json found | open the folder of the AL app; run *AL: Go!* first |
| Cards in the side bar are grey | the reason is shown on the card, usually no project open or folder not trusted |
| Gate `blocked`: compiler or analyzer missing | install AL Language; other locations via `ALC_DLL`, `AL_EXTENSION_PATH`, `DOTNET_PATH` |
| Gate `blocked`: symbols missing | run "AL: Download symbols" for each app |
| Preview: conflicts in the plan | resolve the file or folder with a different type or spelling |
| Preview outdated | the project changed; calculate the preview again, nothing was written |

Errors and suggestions: [GitHub Issues](https://github.com/samdadaa/al-agentura/issues). Please do not attach tokens, secrets or customer data.

## More

See the [changelog](https://github.com/samdadaa/al-agentura/blob/HEAD/CHANGELOG.md) for what is new.

## License

[MIT](https://github.com/samdadaa/al-agentura/blob/HEAD/LICENSE) – Copyright © 2026 Samer Dadah.
