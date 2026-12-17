# Tasks and acceptance — {{PROJECT_NAME}}

## How to proceed

- A ticket is worked on only on explicit instruction; an agent does not pick follow-up tickets itself.
- Allowed states: `Open` → `In Progress` → `In Review` → `Done`; `Blocked` when a decision/dependency is missing.
- `Done` requires human acceptance; a tick or a successful build does not replace it.
- A ticket can be set to `Blocked` on unexpected risks, together with a concretely worded question.
- Distinguish technical and business tests. State a missing test environment explicitly.

## AL-001 — Verify the AL project base

**Status:** Open  
**Priority:** Normal  
**Dependencies:** None  
**Responsible:** To be checked  

### Background / problem
The project templates have been prepared. Whether the configuration fits the target environment and which business AL modules already exist must be determined from the real files. This is a **verification ticket**, not a request to automatically implement invented business logic.

### Goal and measurable result
A confirmed overview of `app.json`, the code base, valid object ID ranges, folder structure and open configuration questions. The results are documented without changing other people's code.

### Scope and non-goals
- In scope: read-only project intake, documented results, concrete proposal for the next tickets.
- Out of scope: moving AL files, inventing new objects, deploying changes, running Git actions.

### Individual tasks
- [ ] Check `app.json`: app ID, publisher, version, runtime, dependencies, ID ranges (mark missing values).
- [ ] Count existing AL objects and files, document the structure profile.
- [ ] Compare actually existing modules and relevant conventions with `docs/`.
- [ ] Record conflicts/questions in the ticket and, if needed, in `docs/PROJECT.md`.
- [ ] Deliver a verification report with limits and a proposal for the next **separately approved** ticket.

### Acceptance criteria
- [ ] All statements about the project can be traced in files.
- [ ] No existing AL files changed or restructured.
- [ ] Unknown requirements marked with `To be checked` instead of assumptions.
- [ ] Affected documentation consistent.

### Tests / evidence
- [ ] Read-only check of the project files executed and documented.
- [ ] Optional compile/analyzer only with an existing environment and approval; result actually documented.
- [ ] Any missing tests or blockers documented.

### Risks / open decisions
- Target environment, module boundaries and project conventions: To be checked.

### Approval
- [ ] A human has accepted the verification report.
- [ ] Status set to `Done` only afterwards.

---

## Template for further tickets (copy and assign an ID)

### AL-XXX — Short business title
**Status:** Open  
**Priority:** To be checked  
**Dependencies:** To be checked  
**Responsible:** To be checked

**Starting point / problem:** To be checked.  
**Goal / target behaviour:** To be checked.  
**Scope and explicitly excluded changes:** To be checked.  
**Affected objects and interfaces:** Define after checking the code.  
**Technical and business requirements:** To be checked.

**Implementation steps:**
- [ ] Check the relevant code base, existing events, IDs and conventions.
- [ ] Agree on the technical approach and special cases.
- [ ] Implement only the approved scope.
- [ ] Check backwards compatibility, permissions, performance, error handling.
- [ ] Update the documentation.

**Acceptance criteria:**
- [ ] Business effect proven with concrete examples.
- [ ] No unintended changes to existing functions.

**Tests / evidence:** Which tests, data, environments, results? Not yet executed.

**Risks / open questions:** To be checked.  
**Approval:** [ ] The user has confirmed the result.
