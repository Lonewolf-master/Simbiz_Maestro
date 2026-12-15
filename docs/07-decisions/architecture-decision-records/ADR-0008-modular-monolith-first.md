# ADR-0008 — Modular Monolith First

**Status:** Confirmed  
**Canonical authority:** [`../../00-governance/decision-log.md`](../../00-governance/decision-log.md), `DEC-0008`

Start with a well-structured modular monolith and extract services only when measured scale, team autonomy, or operational evidence justifies it. The current implementation uses one in-process API gateway and domain modules.
