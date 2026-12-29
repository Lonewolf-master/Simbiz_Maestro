# @simbiz/ui-theme

Shared look for the SiMBBiZ web app (`frontend/`) and admin portal (`admin/`).

| Export | Contents |
|---|---|
| `@simbiz/ui-theme/themes.css` | Colour tokens for every theme (`<html data-theme="…">`), shared spacing/type/radius tokens, text-scale and reduced-motion rules, icon glyph swap rules |
| `@simbiz/ui-theme/themes` | `Theme`, `THEMES`, `THEME_COLOR`, `isTheme`, `themeTone` |
| `@simbiz/ui-theme/wordmark` | `Wordmark` component: the SiMBBiZ logo as a vector outline set in Righteous (SIL OFL 1.1), in the current text colour (DEC-0036) |
| `@simbiz/ui-theme/icons-outlined` | The same `Icon` API and names in Google's Material Symbols **Outlined** style (admin portal, DEC-0049) |
| `@simbiz/ui-theme/icons` | `Icon` component and `IconName` (Material Symbols Rounded, Apache-2.0 — see `third-party/`) |

Source files are consumed directly by each app's Vite/TypeScript build; there is no separate build step.
When adding a theme, update `themes.css`, `src/themes.ts` and the boot script in each app's `index.html`.
