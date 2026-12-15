# ADR-0009 — PostgreSQL and JSONB

**Status:** Confirmed  
**Canonical authority:** [`../../00-governance/decision-log.md`](../../00-governance/decision-log.md), `DEC-0009`

Use PostgreSQL for relational persistence and JSONB for dynamic category/product attributes. Provider-specific production hosting remains separate from this data decision; current migrations and seed tests implement the catalogue foundation.
