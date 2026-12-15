# AGENTS.md — Documentation Integrity Rules

These rules apply to every AI coding agent, documentation agent, and contributor working on this project.

## 1. Mandatory Requirement Traceability

Do not treat a completed documentation folder as proof that the source specification has been fully captured.

- Maintain a traceability matrix that maps every distinct requirement, business rule, constraint, workflow, data decision, integration requirement, and other material item from each authoritative source to its canonical destination in the project documentation.
- Record the source document and section, page, heading, table, diagram, or other available reference; the stable requirement or decision ID; the destination file and section; and the item's status.
- Preserve source references when requirements are reorganized or split across files.
- Do not silently discard information because it appears repetitive. Confirm that it is genuinely equivalent before consolidating it, and preserve all relevant source references.
- Report items that are missing, unresolved, deferred, rejected, superseded, or not yet traceable. Do not claim complete coverage unless the traceability check has actually been performed.
- Keep requirement IDs stable. Do not renumber existing IDs casually when files are moved or reorganized.

## 2. Distinguish Approved Decisions from Proposals

Never present a suggestion, assumption, example, future possibility, or AI recommendation as an approved product or architecture decision.

Use explicit statuses consistently, such as:

- **Confirmed** — explicitly approved by the product owner or established in an authoritative project decision.
- **Proposed** — suggested but not yet approved.
- **Open** — requires clarification or a decision.
- **Deferred** — accepted for consideration or future work, but not part of the current delivery scope.
- **Rejected** — explicitly declined or excluded.
- **Superseded** — replaced by a later approved decision; retain history and the reference to the replacement.
- **Out of scope** — intentionally excluded from the product.

When sources conflict, identify the conflict, cite both sources, explain the implications, and ask the product owner to decide unless an explicit higher-authority or newer approved decision already resolves it. Record approved resolutions in the decision log and update affected documents and traceability links.

Do not infer approval from discussion, illustrative examples, mockups, generated content, or a feature appearing in a supplementary document.

## 3. Written Approved Decisions Take Precedence over UI Mockups

Treat approved written product decisions, requirements, business rules, and the decision log as authoritative sources for system behaviour.

- UI mockups, screenshots, generated images, prototypes, and design references communicate visual direction; they do not independently authorize new business functionality.
- Do not convert a visual element into a functional requirement unless it is supported by an approved written requirement or is explicitly approved by the product owner.
- If a mockup depicts functionality that conflicts with an approved product decision, follow the approved written decision, flag the discrepancy, and do not implement the conflicting functionality.
- In particular, do not infer platform-managed checkout, shopping carts, buyer payments, orders, delivery, fulfilment, or service listings from a mockup where these capabilities are outside the approved product scope.
- Record material mockup-to-specification discrepancies and request clarification when the written scope does not resolve them.

## Enforcement

Apply these rules during repository discovery, requirements analysis, document generation, code planning, implementation, testing, and documentation reviews. If compliance cannot be verified, state the limitation clearly rather than claiming that the work is complete.
