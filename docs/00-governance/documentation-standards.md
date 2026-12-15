# Documentation Standards

## Purpose
This document defines the writing standards, formatting conventions, and maintenance procedures for all project documentation. These standards ensure consistency, traceability, and usability across the documentation system.

## Writing Standards

### Language and Tone
- Use professional, clear technical English
- Be precise and implementation-oriented
- Use consistent terminology (see [glossary.md](glossary.md))
- Prefer active voice and present tense: "The system shall allow..." not "The system should allow..."
- Distinguish clearly between:
  - **Must** — mandatory requirement (shall)
  - **Should** — recommended, deferrable with explicit decision
  - **May** — optional capability
- Avoid vague requirements: prefer "The system shall allow an authenticated user to follow a public vendor store" over "The system should have a good following feature"

### Requirement Statements
Each requirement must include:
- Unique stable identifier (e.g., FR-0001, NFR-0001, BR-0001)
- Clear, testable statement of behaviour
- Rationale or business justification (why)
- Acceptance criteria reference (how tested)
- Status: Confirmed / Proposed / Open / Deferred / Rejected / Superseded / Out of scope

### Terminology Consistency
- Use terms exactly as defined in [glossary.md](glossary.md)
- Do not introduce synonyms for established terms
- Capitalize defined terms when used in requirements: "Vendor", "Store", "Product", "Main Store", "Sub-store"

## Formatting Conventions

### File Organization
- One primary subject per document
- Use heading hierarchy: # H1 (document title), ## H2 (major sections), ### H3 (subsections)
- Maximum line length: 120 characters for readability
- Use relative Markdown links for cross-references: `[Link text](../path/file.md#section)`

### Tables
- Use tables for structured definitions (requirements, data fields, permissions, state transitions)
- Include header row
- Align columns for readability in source view
- Use consistent column ordering across similar tables

### Requirement Tables
Standard columns for requirement tables:
| ID | Requirement | Source | Status | Acceptance Criteria | Notes |
|----|-------------|--------|--------|---------------------|-------|

### Code and Technical Notation
- Inline code: `backticks` for field names, IDs, commands
- Code blocks: fenced with language identifier
- JSON examples: use `json` fenced blocks
- SQL examples: use `sql` fenced blocks

### Diagrams
- Use Mermaid for diagrams where supported
- Provide textual description as fallback
- Link to external diagram tools if needed

## Requirement ID Conventions

| Prefix | Domain | Example |
|--------|--------|---------|
| FR | Functional Requirements | FR-0001 |
| NFR | Non-Functional Requirements | NFR-0001 |
| BR | Business Rules | BR-0001 |
| CON | Constraints | CON-0001 |
| US | User Stories | US-0001 |
| AC | Acceptance Criteria | AC-0001 |
| UC | Use Cases / Workflows | UC-01 |
| API | API Requirements | API-0001 |
| EVT | Event Taxonomy | EVT-0001 |
| DB | Database Requirements | DB-0001 |
| SEC | Security Requirements | SEC-0001 |
| OPS | Operational Requirements | OPS-0001 |
| ADR | Architecture Decision Records | ADR-0001 |

### ID Stability Rules
- Never renumber existing IDs casually when files are moved or reorganized
- If requirements are moved between files, preserve their identifiers
- Only change an ID if a documented reason requires it (record in decision log)
- Use sequential numbering within each domain (0001, 0002, ...)
- Leave gaps for future insertions (e.g., number by 10s: 0010, 0020)

## Cross-Reference Standards

### Internal Links
- Reference other documents using relative paths: `../01-product/requirements.md#fr-0001`
- Use section anchors: `#fr-0001` (lowercase, hyphenated)
- Verify links work after any reorganization

### Source References
Every requirement must trace to its source:
- SRS section number (e.g., SRS §7.2, SRS §11.2)
- SRS requirement ID if present
- Master prompt decision reference (e.g., MP §2.3)
- Meeting or decision record reference

### Traceability Matrix
Maintained in [traceability.md](traceability.md) with columns:
| Source Document | Source Section/Reference | Requirement ID | Destination Document | Status |

## Status Definitions

| Status | Meaning | Usage |
|--------|---------|-------|
| **Confirmed** | Explicitly approved by Product Owner or established in authoritative decision | Default for implemented requirements |
| **Proposed** | Suggested but not yet approved | New ideas, enhancements |
| **Open** | Requires clarification or decision | Ambiguities, conflicts |
| **Deferred** | Accepted for future work, not in current scope | Post-MVP features |
| **Rejected** | Explicitly declined or excluded | Ruled out |
| **Superseded** | Replaced by later approved decision | Retain history and reference to replacement |
| **Out of scope** | Intentionally excluded from product | Documented boundary |

## Maintenance Procedures

### When to Update Documentation
- New or changed requirements from SRS or Product Owner
- Approved decisions from decision log
- Resolved contradictions or ambiguities
- Architecture or data model changes
- API contract changes
- Security or compliance updates

### Change Process
1. Identify affected documents
2. Update requirement IDs if necessary (with traceability note)
3. Update cross-references
4. Update traceability matrix
5. Update decision log if decision-related
6. Update documentation index (README.md)
7. Verify internal consistency (no broken links, no duplicate IDs)

### Versioning
- Documentation does not use semantic versioning
- Changes tracked via git history
- Major restructurings noted in decision log
- SRS version referenced in each document header

## Quality Checklist

Before considering a document complete, verify:
- [ ] All requirements have unique, stable IDs
- [ ] All requirements trace to authoritative source
- [ ] No contradictions with other documents or approved decisions
- [ ] Cross-references point to existing documents/sections
- [ ] Status is explicit for every requirement
- [ ] Terminology matches glossary
- [ ] Tables are readable and consistent
- [ ] Diagrams have textual descriptions
- [ ] Open decisions are clearly marked and linked
- [ ] Document is linked from README index

## Review Cadence
- Full consistency review: each SRS update or major milestone
- Link validation: automated in CI if possible
- Duplicate ID detection: automated check
- Glossary compliance: manual review during editing

---

*See also: [glossary.md](glossary.md), [traceability.md](traceability.md), [decision-log.md](decision-log.md)*