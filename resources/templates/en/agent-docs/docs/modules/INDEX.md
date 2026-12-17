# Module index — {{PROJECT_NAME}}

> The extension generates **no invented modules**. This index is to be maintained later based on the actual AL code. `EXT-008` can systematise the creation of modules; this text is usable with EXT-007 already.

## Way of working

1. Read `app.json` and check the real `src/` structure.
2. Record folders or object groups as *potential* modules without deriving business logic from names.
3. Verify the confirmed responsibility using tables, codeunits, pages, APIs and events.
4. Link verified modules here; leave missing details as **To be checked**.
5. Update changes to interfaces, events and module boundaries together with the ticket changes.

## Overview

| Module | Purpose | Entry / path | Core objects | Dependencies | Confirmed in business terms? |
| --- | --- | --- | --- | --- | --- |
| To be checked | To be checked | To be checked | To be checked | To be checked | No |

## Template for a later module file

> For future `docs/modules/<ModuleName>.md`: **responsibility**, **confirmed business flow**, **affected AL objects with IDs**, **public APIs/events**, **permissions**, **data flow/transactions**, **dependencies**, **relevant tickets and tests**, **open questions**. Enter proven information only.

## Rules

- The standard profile `src/<ObjectType>` names object kinds, not independent business modules.
- The modular profile `src/<Module>/<ObjectType>` is a declared structure but proves no implemented logic yet.
- Do not move or rename existing files because of a module index.

Source: https://alguidelines.dev/docs/agentic-coding/vibe-coding-rules/al-code-style/
