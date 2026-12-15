# Language Policy

## Approved launch languages

The initial launch interface must support both English and French (DEC-0020, approved by the Product Owner on 2026-12-11). English remains the working-language default in the current prototype; a language selector and localized UI are required for launch.

## Current boundaries

- Do not defer French to post-pilot.
- Do not automatically translate user-generated product/store content. The approved language decision covers interface languages only.
- Keep locale handling configurable and use locale-aware date, number, and currency formatting. Currency choice is recorded separately in DEC-0017.

## Remaining policy decisions (ODP-0001)

Before TODO-0007 can close, the Product Owner must confirm:

1. Who owns translation, review, and maintenance of English/French strings.
2. Whether vendor-authored content is shown only as submitted or may include vendor-provided translations.
3. How the interface behaves when a translation key is missing. English fallback is currently a proposal, not an approved rule.

## References

- SRS §6.1 and §20
- [DEC-0020](../00-governance/decision-log.md)
- [ODP-0001](../07-decisions/open-decisions.md)
- [UX/UI internationalization requirements](../03-interfaces/ux-ui.md#8-internationalization-i18n--odp-0001)
- TODO-0007 in [implementation-todo.md](../08-delivery/implementation-todo.md)
