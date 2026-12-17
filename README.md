<div align="center">

**English** · [Deutsch](https://github.com/samdadaa/al-agentura/blob/HEAD/README.de.md)

<img src="https://github.com/samdadaa/al-agentura/raw/HEAD/assets/Logo.png" alt="AL Agentura Logo" width="160">

# AL Agentura

![Version](https://img.shields.io/badge/version-2.2.0-0A9E91?style=flat-square)
![VS Code](https://img.shields.io/badge/VS%20Code-%E2%89%A5%201.90-007ACC?style=flat-square)
![Business Central](https://img.shields.io/badge/Dynamics%20365-Business%20Central-1D2470?style=flat-square)
![Offline](https://img.shields.io/badge/runs-locally%20%C2%B7%20offline-4B46F5?style=flat-square)
![No AI](https://img.shields.io/badge/extension-no%20AI%20%C2%B7%20no%20telemetry-0B6E8A?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-2EA043?style=flat-square)

**Prepare an AL project so that you and your coding agent can start right away: structure, rules, ticket-related context and reproducible checks for Microsoft Dynamics 365 Business Central**

**Version 2.2.0** · English and German (follows the VS Code display language) · VS Code 1.90 or newer · Windows, macOS, Linux

</div>

## Contents

1. [Overview](#1-overview)
2. [Why AL Agentura?](#2-why-al-agentura)
3. [What it looks like](#3-what-it-looks-like)
4. [Quick start](#4-quick-start)
5. [Features](#5-features)
6. [What is created in your project](#6-what-is-created-in-your-project)
7. [Working with a coding agent](#7-working-with-a-coding-agent)
8. [Examples and settings](#8-examples-and-settings)
9. [Quality gates](#9-quality-gates)
10. [Safety and limits](#10-safety-and-limits)
11. [Troubleshooting](#11-troubleshooting)
12. [Documentation](#12-documentation)
13. [Development and tests](#13-development-and-tests)

---

## 1. Overview

A coding agent is only as good as the project it works in: it needs clear folders, short binding rules, the relevant part of the project and a check that says whether its work is right. Building that by hand costs time in every AL project.

**AL Agentura adds exactly these foundations to an AL project you created yourself (for example with Microsoft's *AL: Go!*).** You click through a few steps in its own side bar, see as a tree what would be created, and confirm only at the end. Existing files stay unchanged. Then you write a ticket in `TODO.md` and hand it to your agent.

```
Create the AL project → Complete it → Check readiness → Write a ticket → Context package to the agent → Quality gates
```

The extension contains **no AI**, needs **no account**, sends **no data of its own** (only "Send to Agent" hands the ticket text to your agent, on your click) and works **offline**. It is not an AL compiler and not an agent orchestrator; you keep your agent (Claude Code, Copilot, Codex and others).

### Language

The user interface, messages, generated project files and agent prompts follow the VS Code display language (*Configure Display Language*): **German** for German, **English** for every other language. Existing ticket files keep their own language. In a team with mixed VS Code languages, generated documents change language when another member updates them, and *Check Context Drift* reports them as outdated.

---

## 2. Why AL Agentura?

- **One entry point, clear steps.** A side bar with status and next step instead of a command list and chains of dialogs.
- **See first, then write.** The preview shows the real plan as a tree. Writing happens only after your confirmation, and only what is missing.
- **Nothing is overwritten.** Existing files stay byte-identical; differences can be compared.
- **Matching architecture.** *Standard*, *Modular* or a **custom architecture** with your own modules, folders and capabilities.
- **Less context, better results.** Context packages contain only required rules, affected modules and targeted source paths for the chosen tickets.
- **Honest checks.** A missing tool is `blocked`, never `pass`; required checks that were not executed are named as such.
- **Quiet in operation.** No telemetry, no network access, no runtime dependencies.

---

## 3. What it looks like

Recordings from the Extension Development Host: the "AL Agentura" side bar, completing a project step by step, preview, result, readiness and context package. The images change automatically. The screenshots show the German interface; with an English VS Code the same screens appear in English.

![Using AL Agentura in VS Code: side bar, steps, preview, result, context package](https://github.com/samdadaa/al-agentura/raw/HEAD/assets/screenshots/anleitung.png)

### Ticket management

Create a ticket, view the details, open the generated `TODO.md` and filter the list by status and priority.

![Ticket management: new ticket, detail view, TODO.md, ticket list with filters](https://github.com/samdadaa/al-agentura/raw/HEAD/assets/screenshots/anleitung-tickets.png)

---

## 4. Quick start

| | |
|---|---|
| Requirements | VS Code **1.90** or newer, the **AL Language** extension (Microsoft); for the harness on the command line **Node.js 20** or newer |
| Open | your AL project as a folder in VS Code |
| Time | a few minutes to the first ticket |

### Step 1: create the AL project yourself

`Cmd/Ctrl + Shift + P` → **AL: Go!**, choose platform and name, wait until the project is open.

- **With a test app:** give `<ProjectName>/App` as the path (e.g. `Demo/App`). In the next step AL Agentura creates the test app **next to** the app. It must never be inside the app folder, otherwise the compiler compiles it into the app (the *No nested apps* gate reports that).
- **Without a test app:** a normal path is enough.

The extension does not start *AL: Go!* itself.

### Step 2: complete the project

Click the **AL icon** in the Activity Bar (or in the editor title bar), then the card **Complete project**. The panel leads through the steps; on the left you see progress and your choices, and **Back** is always possible.

1. **Project type:** *Standard* (folders Tables, Pages, Codeunits, PermissionSets), *Modular* (business modules) or *Custom* (modules, object types, capabilities, project intake).
2. **Test app** (only if chosen): confirm the publisher and check the proposed object ID range. The range starts behind the app's range and can be changed; values from your `app.json` are never overwritten.
3. **Preview:** the tree shows what is new, what already exists and what is skipped. Nothing has been written yet.
4. **Run:** confirm **Create missing files**. Whatever Microsoft creates during the preview (symbols, snapshots) does not interfere.
5. **Open workspace:** if the structure lies above the opened folder (test app, `docs`, `harness`, `AGENTS.md`), the result offers **Open workspace**. Work there from now on: app, test app and project files are visible together.

### Step 3: set up the development environment

**AL: Download symbols** (per app), then **Check readiness** and **Quality gates** in the side bar. Compiler, analyzers and .NET runtime are found automatically from *AL Language*.

### Step 4: write a ticket and start the agent

Side bar → **New Ticket**: enter title and requirements → **Create Ticket**. Then generate a **context package** and hand it to the agent. Details in [section 7](#7-working-with-a-coding-agent).

#### Ticket management

**Fields.** A title and at least one requirement are mandatory. Optional: context, acceptance criteria, dependencies. The priority (default Normal) can be chosen.

**Generated automatically:** ticket number, status *Open*, creation and change date, test checklist (adapted to AL project, test app, ControlAddIn, harness) and approval checklist. Every non-empty line becomes an open checkbox; pasted bullets and checkboxes are removed. Empty sections are left out. Nothing is added in business terms, no AI, no network.

**Numbering modes** (selectable in the form, remembered per project):

| Mode | Behaviour |
| --- | --- |
| *Local / Automatic* | highest number of the prefix in the ticket file + 1; leading zeros as present, gaps stay |
| *External / Manual* | number from Azure DevOps or similar: `4821` → `AL-4821`; a complete number stays unchanged |

Prefix: setting `alAgentura.tickets.prefix`, otherwise `affix` from `al-agentura.json`, otherwise the prefix of existing tickets, otherwise `AL`.

**File.** AL Agentura finds all `TODO*.md` in the opened folder and its subfolders (monorepo with one list per project); dependency, output and hidden folders and links are skipped. Under *Folder* and *Ticket file* you choose the list; a project with `app.json` but without a list is offered too. The default is the `TODO.md` in the opened folder, otherwise the first one found; `alAgentura.tickets.file` sets another one. New tickets are appended, what exists is kept byte for byte. The spelling of status, priority and date follows the file (e.g. *Offen*, *P1*).

**Overview.** Search, filter by status and priority, progress (only checkboxes under *Requirements*). All ticked does not mean *Done*.

**List.** Columns status, priority, progress, *Created*, *Updated*. Filter by text, status, priority and date range (calendar). Tickets without a date do not appear while a date filter is active; their number is shown.

**Format for agents.** Only `## Prefix-Number — Title` (two hash marks) is recognised; sections start with `###`. New ticket files explain this in a comment at the top, generated `AGENTS.md` files contain the section, and *Ticket format for agents* appends it to an existing `AGENTS.md` after a preview. Older entries of another form stay unchanged.

**Status and delete.** The status is changed right in its column of the list and saved at once. Tick one or more tickets and choose *Delete*: after a confirmation that names them, their whole content is removed from the file. A ticket that changed in the meantime is not deleted.

**Details.** A click on a ticket shows all sections. Status and priority (fixed selection fields) and every checkbox are saved immediately when clicked. From there: *Edit* or *Open in file*.

**Synchronisation.** The file is the only data source. Changes by agents, Git or the editor appear by themselves in list, details and open form. Your inputs in the form are kept; untouched fields and ticked items are taken over. If both changed the same field, AL Agentura shows the state of the file and overwrites it only on *Save my details*. Unsaved inputs are kept when you switch views, but not across closing VS Code.

**Limits.** Nothing is written while the editor has unsaved changes. Sections the form cannot show without loss (e.g. nested checklists) are edited directly in the file. Local numbers are unique only within one file: when working on several branches in parallel use the external number; duplicates after a merge are reported, never renumbered.

### Commands

All tasks are cards in the side bar. Via the command palette (`Cmd/Ctrl + Shift + P`):

| Command | Purpose |
| --- | --- |
| **AL Agent: Start** | opens the "AL Agentura" side bar with all tasks |
| **AL Agent: Complete AL Project** | add structure, rules and checks to a created AL project |
| **AL Agent: Check Readiness** | what is missing before development? |
| **AL Agent: Improve Project** | add capabilities, modules or agent adapters |
| **AL Agent: Create Context Package** | context or short prompt for one or more tickets |
| **AL Agent: New Ticket** | create a new ticket in a form |
| **AL Agent: Ticket Management** | search and edit tickets, see progress |
| **AL Agent: Check Context Drift** | detect outdated documentation and update it after confirmation |
| **AL Agent: Run Quality Gates** | run checks (trusted folders only) |

---

## 5. Features

<details open>
<summary><b>Complete project</b></summary>

- Stepper in one panel: project type, modules, object types, capabilities, project intake, test app, preview, run, result.
- *Standard*, *Modular* or *Custom*; the architecture engine creates only the folders the project needs.
- Optional capabilities: ControlAddIn with starter, API, reports, translations, background processes, separate test app, UI tests, harness and quality gates, test data strategy, CI example.
- Incomplete inputs are kept as a draft and can be discarded.
- `app.json` and `launch.json` of your app stay unchanged.
</details>

<details>
<summary><b>Readiness</b></summary>

- Shows stage by stage what is missing before the first build: AL project, AL Language, AL configuration, connection (`launch.json`), symbols, compiler and .NET; then "ready to compile", "build confirmed", "sandbox ready".
- Offers the next step as a button (for example downloading symbols).
</details>

<details>
<summary><b>Improve project</b></summary>

- Finding with reason, then choose capabilities, agent adapters (Claude, Copilot) and new modules.
- Preview, confirmed creation of missing files only, then comparison of differing files.
- `al-agentura.json` and unchanged generated documents are updated only after a confirmation of their own.
</details>

<details>
<summary><b>Context packages</b></summary>

- For one or more tickets (also all at once): required rules, affected modules, targeted source paths.
- Budget and omissions are visible; the size is given as a marked estimate (characters/4).
- The package is shown, not stored; it can be copied as a full package or as a short prompt.
</details>

<details>
<summary><b>Context state (drift)</b></summary>

- Detects outdated generated documentation and outdated context packages.
- Updates only unchanged generated files, after selection and confirmation, with comparison and log. Files edited by hand are never overwritten.
</details>

<details>
<summary><b>Harness and quality gates</b></summary>

- Dependency-free runner with evidence (`--evidence`), CI example and confirmed execution in VS Code.
- Text checks, symbols, compiler, analyzers, tests, project commands and manual gates.
</details>

<details>
<summary><b>AL development rules</b></summary>

- Versioned rule library in every project, usable offline: style, naming, architecture, performance, events, errors, tests, security, upgrade, translations, analyzers, integration.
- The level of every rule is marked (platform, recommendation, convention); they are configurable recommendations, not invented Microsoft obligations.
</details>

---

## 6. What is created in your project

After completing you find, depending on your choices, among others:

| File or folder | Purpose |
|---|---|
| `AGENTS.md` | short entry point and working rules for coding agents (an existing `AGENTS.md` is only extended by a marked block) |
| `TODO.md` | where you write tickets; one ticket per task |
| `GETTING_STARTED.md` | copy prompt for the first task |
| `AGENT_INITIALIZATION.md`, `docs/GAPS.md` | detected project state and open points |
| `docs/` | project, architecture, conventions, quality, AL rules (`docs/engineering/al/`), module index |
| `al-agentura.json` | specification: what the project is (modules, capabilities); can be extended by hand |
| `harness/` | quality gate runner and configuration |
| `Test/` | separate test app next to the app (if chosen) |
| `*.code-workspace` | workspace with app, test app and project files |
| `CLAUDE.md` | adapter that refers to `AGENTS.md` (if chosen) |

For an existing project there is first a module index and a list of gaps. Business content is added by an agent after checking; AL Agentura invents no business logic.

---

## 7. Working with a coding agent

1. **Write a ticket:** in `TODO.md` a heading `## T-001 – Title` with description and acceptance criteria.
2. **Generate a context package:** side bar → **Context package**. Choose tickets (the checkbox at the top selects all), check the affected modules, **Generate package**.
3. **Hand over:** **Copy short agent prompt** is usually enough, because the agent reads `AGENTS.md`, `TODO.md` and the linked documents in the project itself. The **full package** helps when the agent has no file access. Alternatively use the start prompt from `GETTING_STARTED.md`.
4. **Check the result:** run **Quality gates** and **Check context state**.

A commissioned ticket covers implementation, tests, bug fixes and documentation. A ticket is worked on only when you select it explicitly, never the whole list automatically.

---

### Send tickets directly to the agent
In ticket management tick one or more tickets and choose **Send to Agent**. AL Agentura checks dependencies, creates the context package and opens a new session of the agent. The status changes only through the agent.

| Agent | Behaviour |
|---|---|
| Codex | starts by itself |
| GitHub Copilot | sends by itself; appears after signing in |
| Claude Code | only prefills, you press Enter |

Limits and versions: [module Agent Dispatch](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/modules/AgentDispatch.md) (German).

## 8. Examples and settings

### A more complex example

Billing with differently structured modules: choose **Custom**. The specification is then in the project as `al-agentura.json` and can be extended by hand; **Improve project** compares it with the project.

```json
{
  "schemaVersion": 1,
  "name": "Billing Suite",
  "layout": "modular",
  "features": ["harness"],
  "modules": [
    { "name": "Billing", "layout": "by-object-type", "objectTypes": ["Tables", "Codeunits"], "dependsOn": ["shared"] },
    { "name": "Metering", "layout": "custom", "folders": ["Import", "Validation"] },
    { "name": "Shared" }
  ]
}
```

Modules without details stay flat. Technical values (publisher, version, runtime, ID range) come from your app's `app.json`, nothing is invented.

### Upgrade an existing project

Side bar → **Improve project**: read the finding → choose capabilities → preview → **Create missing files**. If a project contains its own AL code, `.al` starters are included as `.al.template`; `app.json` is never changed.

### Settings

| Setting | Default | Effect |
|---|---|---|
| `alAgentura.context.budgetCharacters` | 60000 | character budget for context packages; required rules are never shortened, you are warned when it is exceeded |
| `alAgentura.tickets.file` | `TODO.md` | fixed ticket file relative to the opened folder |
| `alAgentura.tickets.prefix` | empty | prefix of new ticket numbers |
| `alAgentura.tickets.numbering` | `local` | default numbering: `local` or `external` |
| `alAgentura.context.watchDrift` | on | detect outdated documentation in the background and show it in the status bar; nothing is changed |

---

## 9. Quality gates

Side bar → **Quality gates** or `node harness/run.mjs --evidence` on the command line.

- Compiler and analyzers of AL Language and the matching .NET runtime are found automatically; symbols in `.alpackages` are required.
- In VS Code the panel shows all project commands and the trust notice before starting; only **Run** starts anything.
- Results are shown in the panel; every finding has a button that opens the affected file.
- AppSource projects report analyzer errors until the publisher details are in `app.json`.
- Manual gates are proven with a fingerprint; see `harness/README.md` in the target project.

---

## 10. Safety and limits

- Writing only to local `file:` targets, after preview and consent. Only unchanged documents generated by AL Agentura are overwritten, after selection and confirmation.
- Restricted Mode (untrusted folder): reading and text templates; **no** program execution, quality gates are blocked.
- Quality gates run commands from the project configuration only after confirmation, without a shell. Confirm only for projects you trust.
- No telemetry, no network access of its own, no agent control. AL Language and symbol download are installed only on your click, through VS Code or Microsoft.
- The interface runs in an isolated webview (strict Content Security Policy, every input is checked against the displayed page).
- Not tested automatically: Business Central client, AL tests in a sandbox, Windows and Linux.
- AL parser, secret and bridge checks are text checks without a guarantee.

---

## 11. Troubleshooting

| Message | Cause and step |
| --- | --- |
| No app.json found | open the folder of the AL app (not the parent); run *AL: Go!* first |
| Cards in the side bar are grey | the reason is shown below, usually: no project open or folder not trusted |
| Gate `blocked`: compiler or analyzer missing | install AL Language; other locations via `ALC_DLL`, `AL_EXTENSION_PATH`, `DOTNET_PATH` |
| Gate `blocked`: symbols missing | "AL: Download symbols" per app |
| `alc` does not start | install the required .NET runtime |
| Preview: "Conflicts in the plan" | first resolve the file or folder with a different type or spelling |
| Preview outdated | the project changed since the preview; calculate it again, nothing was written |
| Specification rejected | the message names the field; only `schemaVersion` 1 |

Errors and suggestions: [GitHub Issues](https://github.com/samdadaa/al-agentura/issues). Please do not attach tokens, secrets or customer data.

---

## 12. Documentation

The project documentation of this repository is written in German.

| Topic | File |
| --- | --- |
| Concept and non-goals | [KONZEPT.md](https://github.com/samdadaa/al-agentura/blob/HEAD/KONZEPT.md) |
| Tasks and status (V2) | [TODO2.md](https://github.com/samdadaa/al-agentura/blob/HEAD/TODO2.md), [follow-up](https://github.com/samdadaa/al-agentura/blob/HEAD/TODO2_FIX.md) |
| User interface | [TODO_UI.md](https://github.com/samdadaa/al-agentura/blob/HEAD/TODO_UI.md), [docs/modules/UI.md](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/modules/UI.md), [ADR 0009](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/architecture/adr/0009-cockpit-ui.md) |
| Ticket management | [docs/modules/Tickets.md](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/modules/Tickets.md), [ADR 0010](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/architecture/adr/0010-ticket-management.md) |
| V1 history | [TODO.md](https://github.com/samdadaa/al-agentura/blob/HEAD/TODO.md) |
| Developer handbook | [GETTING_STARTED.md](https://github.com/samdadaa/al-agentura/blob/HEAD/GETTING_STARTED.md) |
| Working agreement for coding agents | [AGENTS.md](https://github.com/samdadaa/al-agentura/blob/HEAD/AGENTS.md) |
| Architecture and decisions | [docs/architecture/](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/architecture/ARCHITECTURE.md) |
| Modules | [docs/modules/INDEX.md](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/modules/INDEX.md) |
| Conventions | [docs/engineering/CONVENTIONS.md](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/engineering/CONVENTIONS.md) |
| Security | [docs/security/SECURITY.md](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/security/SECURITY.md) |
| Test strategy | [docs/quality/TEST_STRATEGY.md](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/quality/TEST_STRATEGY.md) |
| Local development | [docs/operations/LOCAL_DEVELOPMENT.md](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/operations/LOCAL_DEVELOPMENT.md) |
| Marketplace/release | [docs/operations/MARKETPLACE.md](https://github.com/samdadaa/al-agentura/blob/HEAD/docs/operations/MARKETPLACE.md) |
| Changes | [CHANGELOG.md](https://github.com/samdadaa/al-agentura/blob/HEAD/CHANGELOG.md) |

---

## 13. Development and tests

```bash
npm ci
npm run compile
npm test               # compile + Node unit tests
npm run test:host      # real VS Code host (VS Code required)
npm run verify         # full quality run including package check
npm run package        # build the VSIX
npm run clean:release  # remove generated artefacts and old VSIX
```

**F5** starts the Extension Development Host. Development with Node.js 22 or newer.

## License

[MIT](https://github.com/samdadaa/al-agentura/blob/HEAD/LICENSE) – Copyright © 2026 Samer Dadah.
