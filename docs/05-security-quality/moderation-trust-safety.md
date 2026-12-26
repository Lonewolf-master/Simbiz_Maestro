# Moderation and Trust & Safety

## Status

**Partially implemented intake; planned control model.** Authenticated users
can submit reports for comments and product/store reviews. Intake validates the
target, prevents self-reports, is rate limited and append-only audited, and
remains `open` for the future queue. No moderation queue, staff action
workflow, appeals, or verification workflow is implemented.

Review reciprocity between vendor owners emits a flag-only
`SOCIAL_ABUSE_SIGNAL`; it is not a finding of abuse and does not automatically
hide or remove content.

## Required case lifecycle

Reports should identify target, reason, evidence, reporter protections, assignment, status, action, actor, notification, escalation, appeal, and immutable history. Actions must be proportionate and distinguish edit request, hide/remove, warning, suspension, and no action.

## Trust boundaries

Verified Business and Certified Vendor are separate concepts. Neither badge may imply product quality, fulfilment, payment protection, or delivery. Reviews must not be labelled verified without an approved evidence source. Rights, prohibited-goods, media, and physical-goods-only policies require approved wording and review ownership.

### Implementation status (TP-0804)

- **Data model:** `vendors.verification_status` (`unverified|pending|verified|rejected`) and `vendors.certification_status` (`none|in_progress|certified|expired`) are separate columns since migration `0003` (DEC-0007). They are never merged or derived from each other.
- **Public exposure:** `GET /stores/:slug` and the product-detail store summary return `trust: { verification_status, certification_status }` — two distinct keys so clients cannot conflate them.
- **Display rules (as built):** the frontend renders "Verified business" only when `verification_status === 'verified'` and "Certified vendor" only when `certification_status === 'certified'`; `pending`/`in_progress`/`rejected`/`expired` states earn no badge. Whenever any badge renders, a disclaimer states that badges reflect platform checks only and do not guarantee product quality, fulfilment, or payment protection (`TrustBadges` in `features/catalogue/components.tsx`, shown on store pages and product-page store cards).
- **Not yet implemented:** badge *issuance* workflows (Wave N), evidence/expiry/appeal metadata display, and any verified-purchase review labelling (blocked on OD-006/OD-018).

## Traceability

SRS §§5.4, 7.5, 7.12, 15.3; `BR-*`, `FR-ADM-*`, `FR-SOC-*`; TODO-0057, TODO-0065–0067, TODO-0080, TODO-0110.
