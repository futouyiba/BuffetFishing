---
name: search-buffetfishing-docs
description: Route BuffetFishing project knowledge lookups to local repository documents first, and consult Feishu only when local material is insufficient and upstream large-project context or numerical source data is necessary. Use for design intent, requirements, numerical rules and rationale, historical decisions, ambiguous project terminology, or cross-system context. Do not use Notion or the FG Google Drive library. Do not trigger for code-local facts, routine bug fixes, styling, refactoring, test execution, or tasks fully specified by the user or local files.
---

# Search BuffetFishing Docs

Treat this as a read-only workflow unless the user explicitly asks to edit or publish documentation.

## Source order

1. Search local project documents first.
2. Inspect current code and tests when the question concerns implemented behavior.
3. Consult Feishu only when the local project material is insufficient and the missing answer materially affects the task.
4. Do not search Notion or the FG Google Drive document library. Use either only if the user explicitly reverses this project rule in a future request.

## Search local material

Start with the narrowest relevant local source:

- `docs/`: primary product, system, numerical, contract, audit, and decision documents for this web game or simulator.
- `README.md`, `progress.md`, and `design-qa.md`: repository orientation, current progress, and implementation-review context.
- `exports/feishu-*/`: local snapshots previously exported from Feishu; prefer these before making a new remote request.
- Current code and tests: authority for what the running implementation actually does.

Search filenames and contents with exact feature names, mechanics, field names, formulas, and likely Chinese synonyms. Read the best matching document rather than scanning the whole corpus. Reuse material already read during the current task and stop when evidence is sufficient.

When several local documents overlap, prefer the one that is directly scoped to the question and has the clearest authority or decision status. Do not assume that a newer filename alone makes a document authoritative; inspect its stated scope, version, governance status, and dependencies.

## Decide whether Feishu is necessary

Consult Feishu only when at least one condition applies:

- No local document answers a material question about design intent, a formula, a source table, or a numerical rationale.
- Local documents explicitly point to a Feishu document or sheet for the missing current value or rule.
- Local sources conflict and the upstream large-project record is needed to explain or resolve the conflict.
- A term or cross-system dependency belongs to the larger project and cannot be interpreted safely from this simulator's local scope.
- The user explicitly asks to check Feishu.

Do not consult Feishu merely to reconfirm a fact already established locally, to research unrelated parts of the larger project, or to broaden a task that is fully specified by the user.

## Keep the project boundary clear

`BuffetFishing` is a reduced web-game prototype or simulator extracted from a larger project. Its purpose is to validate selected numerical systems and distilled gameplay rules, not to reproduce the full project.

When reading Feishu:

- Search narrowly for the exact numerical rule, formula, table, mechanic, or dependency needed.
- Import only the context required for this simulator's validation target.
- Do not assume that every large-project requirement applies to the reduced simulator.
- Treat local simulator decisions and adaptations as intentional unless stronger evidence shows they are stale or mistaken.

## Feishu query budget

- Default to one precise search and one read of the best result.
- Follow a directly related document or expand the search only for material ambiguity, conflicting evidence, a high-impact choice, or an explicit request for deeper research.
- Reuse fetched documents within the current task and avoid equivalent repeat searches.
- If Feishu is unavailable, continue from local sources and state which upstream question remains unchecked.

## Report sources and conflicts

Distinguish clearly between:

- user-provided requirements;
- local simulator design intent;
- current code or test behavior;
- local Feishu export snapshots; and
- newly fetched Feishu context from the larger project.

If sources disagree, state the disagreement instead of silently combining them. Link any Feishu document used. If no reliable answer is found, say what local material was checked, what Feishu query was attempted when applicable, and label the remaining conclusion as an inference.
