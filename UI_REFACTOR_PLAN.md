# FluxSend UI refactor plan

Audit date: 25 December 2026

Reference: the deployed static site in `static-site/landing.html`, `static-site/legal.css`, and the server-side files mirrored by `static-site/Dockerfile`.

Scope correction: `src/pages/LandingPage.tsx` is a legacy React route and is not the current `fluxsend.app` implementation. It is not evidence for this audit and must not be changed as part of the application refactor.

## Executive decision

Use the static marketing site as the FluxSend visual source of truth. The repository already shares some of its foundations, especially Datatype, indigo, and the GitHub inspired canvas colors, but the product app has accumulated a second presentation system. Admin and authentication screens override the theme with hard-coded colors and gradients, and most product text is forced to weight 700.

The refactor should bring the application under the hosted site's visual language without copying its marketing scale into dense product screens:

- Graphite and soft gray surfaces, with indigo used sparingly for actions and selected state.
- Datatype throughout, with 500 weight for body copy and 600 or 700 for emphasis and headings.
- Flat backgrounds, rounded controls and cards, crisp borders, and generous but disciplined spacing.
- Fast, restrained motion using the hosted site's easing curve and reduced-motion fallbacks.
- Clear, direct product copy instead of legacy slogans and unsupported security claims.

The application should retain its denser sidebar, table, drawer, and dialog patterns while adopting the static site's tokens, typography, radii, interaction states, and copy voice.

## Reference baseline

| Area | Static marketing site | Current application |
| --- | --- | --- |
| Dark canvas | `#0d1117`, panels `#10161e` and `#0b1017` | Uses `#0d1117`, but cards remain `#161b22`; several auth screens use separate blue-black surfaces |
| Light canvas | `#f6f8fa`, panels `#ffffff` | MUI shell matches, but login, verification, upload hover, and several components ignore it |
| Brand accent | `#6366f1` for graphic accents; `#4f46e5` for action backgrounds and light-theme text; `#818cf8` for dark-theme text and links | Uses `#6366f1` as both a decorative accent and the primary action/text color |
| Typography | Datatype, body weight 500, headings weight 700, display tracking around `-0.045em` | Datatype, but body, normal, medium, semibold, and almost every MUI variant are forced to weight 700; bold is 800 |
| Radius | Buttons 8px, navigation 999px, cards commonly 16px or 24px, embedded media 12px or 16px | Global MUI radius 6px, mixed with Tailwind and inline radii |
| Layout | 1240px content width, pill navigation, flat sections, explicit skip link | MUI container and grid with legacy nine-card feature grid; no skip link |
| Motion | Named cubic-bezier easing, explicit property transitions, reduced-motion support, 44px minimum controls | Mostly generic `ease` or `easeOut`, autoplaying loops, `transition: all` in places, no application-level reduced-motion handling |
| Content | Storage ownership, workspaces, scoped keys, expiring links, demos, plans, FAQ, docs, and legal links | Older slogans, outdated plan explanation, no FAQ or legal links, incomplete footer, and some potentially inaccurate claims |

## Findings

### Critical

**C1. Keyboard users cannot navigate folders in the file browsers.**

Folder names and surrounding cells are clickable table cells rather than links or buttons. They have no keyboard focus or activation, and the folder action menu does not offer an equivalent open action. The same pattern is duplicated in the personal and workspace browsers.

Evidence: `src/pages/FilesPage.tsx:449`, `src/pages/FilesPage.tsx:455`, and the matching table in `src/components/WorkspaceFilesBrowser.tsx`.

Change: render the folder name as a router link. Keep row hover as a visual shortcut, not the only interaction. Give the selection checkbox a file or folder specific accessible name and do not make the entire row the primary control.

### Major

**M1. The product application does not consume the static site's design system.**

The static site defines a complete light and dark token set, restrained type hierarchy, action colors, radii, easing, focus treatment, and control sizing. The product app redefines similar values in React and CSS with different panels, weights, radii, and accent roles, then overrides them again inside individual pages. This makes the product feel unrelated to the deployed brand.

Evidence: `static-site/landing.html:78`, `src/App.tsx:28`, and `src/styles/global.css:17`.

Change: port the static site's semantic tokens into one application theme module and derive MUI component defaults from it. Keep the dense product layout, but remove page-level palette, weight, gradient, and radius inventions.

**M2. Authentication and verification screens ignore the shared theme system.**

Login is two fixed dark gradient panels regardless of the selected theme. Verification pages repeat a different fixed dark gradient and card treatment. These screens look like separate products from both the static site and the application shell.

Evidence: `src/pages/LoginPage.tsx:155`, `src/pages/LoginPage.tsx:199`, `src/pages/PasswordVerifyPage.tsx:59`, `src/pages/PasswordResetVerifyPage.tsx:97`, and `src/pages/PasswordAttachVerifyPage.tsx:64`.

Change: use one theme-aware authentication shell for login, registration, reset, and verification. Put the task and form first. On narrow screens, move or compress the supporting copy so the form remains near the top of the page. Use the same logo treatment, surface colors, buttons, radius, and focus styles as the rest of the product.

**M3. The type system is flattened by global weight overrides.**

Body text is weight 700, all MUI variants are weight 700, normal and medium utility classes are forced to 700 with `!important`, and bold is raised to 800. This removes the hierarchy the hosted site gets from 500 body copy and 700 headings, and it makes tables and dense workflows harder to scan.

Evidence: `src/styles/global.css:5`, `src/styles/global.css:11`, and `src/App.tsx:51`.

Change: remove the global overrides. Set body and body-sized UI copy to 500, labels and navigation to 600, headings to 700, and reserve 700 for primary actions and strong data values. Remove 800 and 900 weights from product UI. Use one type scale and avoid arbitrary sizes such as `0.65rem`, `0.7rem`, and `0.8125rem`.

**M4. The primary accent is used in roles where it does not have enough contrast.**

`#6366f1` has approximately 4.24:1 contrast against `#0d1117` and 4.47:1 against white. Both are below the 4.5:1 normal-text threshold. The application uses it for captions, links, labels, and button backgrounds.

Evidence: `static-site/landing.html:79`, `src/App.tsx:33`, and repeated inline accent colors across application pages.

Change: use `#4f46e5` for filled actions and light-theme text, `#818cf8` for dark-theme text, and keep `#6366f1` for borders, icons, washes, and decorative emphasis. Recheck semantic success, warning, error, chart, and disabled colors in both themes.

**M5. Icon-only controls and row selection have missing or weak accessible names.**

The mobile navigation, upload drawer, theme switch, account menu, and drawer close controls in the app bar have no accessible names. Similar omissions occur in uploads, API keys, previews, and workspace actions. Tooltips and `title` attributes are not a reliable replacement for concise accessible names. Table select-all and per-file checkboxes also have no context-specific labels.

Evidence: `src/components/AppLayout.tsx:288`, `src/components/AppLayout.tsx:293`, `src/components/AppLayout.tsx:298`, `src/components/AppLayout.tsx:301`, `src/components/AppLayout.tsx:362`, and `src/pages/FilesPage.tsx:479`.

Change: add concise `aria-label` values to every icon-only button, including the item context where necessary. Mark decorative icons hidden. Prefer Lucide consistently, as the application already standardizes on it. Reuse the stronger accessible pattern already present in the file version history dialog.

**M6. Page heading hierarchy does not describe the application structure.**

The application shell is a `<main>` landmark, but its route titles generally render as `h5` without a page-level `h1`. Verification screens also use `h5`. Heading navigation therefore starts at an arbitrary level and does not announce the current page clearly.

Change: each route should have one `h1`, usually the route title. Card and section titles should descend from it as `h2` and `h3`. Do not choose a visual size by choosing an unrelated heading level; choose the semantic level and style it with `variant` or component styling.

**M7. Motion does not inherit the static site's restraint or accessibility behavior.**

The static site defines a shared easing curve and a reduced-motion contract. Application controls use defaults and generic easing, while transitions do not share that contract.

Evidence: `static-site/landing.html:107`, `static-site/landing.html:1568`, and the absence of `prefers-reduced-motion` handling in application source.

Change: use the hosted cubic-bezier easing and explicit transitions for controls, not `all`. Reveal motion should be transform and opacity only. Pause or replace autoplaying demos for reduced-motion users and provide a still poster. Keep continuous motion out of task screens.

**M8. Several shared surfaces and states break in light or dark mode.**

The upload drop zone uses fixed light indigo backgrounds. Settings uses light-only slate borders. Analytics tooltips are always dark. The theme provider toggles a class but does not set `color-scheme`; the document theme-color is always dark; and there is no pre-paint theme initialization. This produces contrast and color flashes, along with inconsistent native controls.

Evidence: `src/pages/UploadPage.tsx:69`, `src/pages/SettingsPage.tsx:144`, `src/pages/AnalyticsPage.tsx:375`, `src/hooks/ThemeModeProvider.tsx:13`, and `index.html:8`.

Change: replace fixed surface colors with semantic tokens and move theme initialization into a small inline pre-paint script, as the static site does. Set `color-scheme` and update `theme-color` with the active theme. Use a selected light or dark preference, with system preference as the default.

**M9. Interaction states and async feedback are inconsistent.**

Many pages use a centered spinner or disappear while loading. Some status changes are visual text without a live region. Login errors move between a toast and a generic lowercase `login failed` field message, and internal details such as “Challenge ID” are shown after registration. Buttons use a mix of `...` and `…`, sentence case and Title Case, and “Submit” style labels.

Evidence: `src/pages/LoginPage.tsx:263`, `src/pages/LoginPage.tsx:287`, `src/pages/FilesPage.tsx:335`, and `src/pages/AnalyticsPage.tsx:351`.

Change: use layout-shaped skeletons for route and panel loading, inline specific errors beside the affected control, focus the first invalid field, and expose asynchronous status with `role="status"` or an equivalent live region. Keep success and error toasts for completion events. Use the ellipsis character, sentence case, and verb plus object labels. Remove the challenge ID from customer-facing copy.

**M10. Authentication copy needs verification before the visual refactor.**

The login page says “Encrypted transfers,” which can imply end-to-end encryption. Signed download URLs and private object storage do not establish that claim.

Change: use the static site's approved language, which describes storage ownership, signed links, expiry, access rules, and private buckets. Do not introduce stronger security claims in authentication, documentation links, or empty states.

### Minor

**m2. Datatype is loaded from a third party without preload.**

The static site self-hosts and preloads Datatype. The application loads it from Google Fonts, which adds a third-party request, can delay first render, and may violate a deployment's content security policy.

Evidence: `index.html:13`.

Change: bundle the same font files and preload the critical subset with `font-display: swap`.

**m3. Analytics lacks a text equivalent for the activity chart.**

The chart is a Recharts SVG with a dark tooltip hard-coded into a theme-aware page. It needs an accessible name, theme-aware colors, and a concise text summary or data table.

Evidence: `src/pages/AnalyticsPage.tsx:368`.

**m4. Compact icon buttons are visually and physically small.**

Several table and toolbar controls use small icon buttons around 32px while the hosted controls use a 44px minimum target. WCAG 2.2 does not require 44px for AA, but larger targets improve touch and motor accessibility.

Change: use 40px to 44px targets in touch layouts, or ensure the hit area reaches 44px without changing visual density.

## Page-by-page scope

| Area | Required change |
| --- | --- |
| `/login` and registration | Build one theme-aware auth shell, put the form first on mobile, replace legacy slogans, remove the challenge ID, use specific field errors, and show progress in the submit button. |
| Password verification routes | Use the common auth shell, semantic headings, one clear action, and live status announcements. Keep success states calm and specific. |
| Share and workspace-share routes | Retain the focused single-card pattern, move colors and radii to tokens, align branding, label password visibility controls, and use theme-aware disabled and caption text. |
| Application shell | Keep the desktop sidebar and mobile drawer, but centralize surface, divider, focus, radius, and weight tokens. Add accessible names to every toolbar action and make the navigation a named `<nav>`. |
| Files and workspace files | Make folder names real links, label selection controls, move completed rows to the common table style, provide useful empty-state actions, and standardize loading and error states. |
| Uploads and upload manager | Make “Add files” the actual control. Treat the surrounding drop zone as supplementary drag-and-drop, not the only click target. Use tokenized hover and drag states and add live upload progress. |
| Workspaces and workspace detail | Keep the card grid and tabs, reduce table density, label edit/delete controls, preserve destructive confirmations, and use the common header and card primitives. |
| API keys | Keep the warning and scope selection, but label reveal, copy, and revoke controls. Use a responsive stacked layout on mobile instead of relying on a wide table. |
| Settings | Remove light-only borders, simplify the danger zone while preserving confirmation, and apply the common card and heading hierarchy. |
| Analytics | Tokenize chart colors, add an accessible chart name and text alternative, use tabular numerals, and present quota warnings consistently. |

## Target system

### Color roles

Do not replace every use of the brand indigo with one token. Define distinct roles:

| Role | Light | Dark |
| --- | --- | --- |
| Page background | `#f6f8fa` | `#0d1117` |
| Primary surface | `#ffffff` | `#10161e` |
| Secondary surface | `#f6f8fa` | `#0b1017` |
| Primary text | `#1f2328` | `#e6edf3` |
| Secondary text | `#57606a` | `#8b949e` |
| Border | `#d0d7de` | `#30363d` |
| Action and light-theme accent text | `#4f46e5` | `#4f46e5` |
| Decorative accent | `#6366f1` | `#6366f1` |
| Dark-theme accent text | Not applicable | `#818cf8` |
| Focus ring | `#4f46e5` | `#818cf8` |

These values should exist once as CSS variables and once as the MUI theme derived from the same definitions. Raw hex values should be exceptional outside those definitions and data visualization palettes.

### Typography and geometry

- Datatype for headings, body, and controls.
- Body copy at 16px and weight 500; small supporting text at 14px and weight 500.
- Navigation, field labels, table labels, and compact buttons at weight 600.
- Page headings and card headings at weight 700 with balanced wrapping.
- Display letter spacing may stay close to the hosted site's `-0.045em`; dense product headings should use a quieter `-0.02em` to `-0.03em`.
- Controls and main button height at least 44px, except compact table controls whose interactive area must still remain comfortable.
- Button radius 8px, standard card radius 16px, feature card radius 24px, navigation and status pills 999px.
- Use the existing spacing scale and common values 4, 8, 12, 16, 24, 32, 40, 48, 64, and 80px.

### Motion

- Micro interactions: about 200ms to 240ms.
- Menus and drawers: about 280ms to 320ms.
- Section reveals: about 700ms to 800ms.
- Shared easing: `cubic-bezier(0.32, 0.72, 0, 1)`.
- Animate only the properties that need to change.
- Reduced motion removes autoplaying loops, travel, and blur, while preserving immediate focus and state feedback.

## Implementation sequence

### Phase 1: foundation and critical access

1. Define the shared light and dark tokens and derive the MUI theme from them.
2. Remove global weight overrides and correct the primary indigo roles.
3. Self-host Datatype and add pre-paint theme initialization, `color-scheme`, and dynamic theme color.
4. Fix folder navigation and all clickable landing demos and carousels.
5. Add accessible names to shell toolbar actions and selection controls.

Exit criteria: one token source, no forced global weights, no keyboard-only roadblocks in file navigation or demos, and no primary accent text below 4.5:1.

### Phase 2: authentication and public share routes

1. Apply the shared authentication shell to login, registration, reset, and verification.
2. Apply the focused card pattern to public and workspace-share routes.
3. Remove stale or unverified security claims and internal identifiers.

Exit criteria: every unauthenticated application route is theme-aware, consistent with the static site, and usable at mobile widths.

### Phase 3: application chrome and common page patterns

1. Restyle the sidebar, top bar, page headers, cards, tables, forms, dialogs, drawers, alerts, skeletons, and empty states through the shared MUI theme.
2. Introduce shared page title and state patterns where repeated markup is currently drifting.
3. Refresh uploads, settings, API keys, workspaces, and analytics in that order.
4. Add responsive layouts that do not require horizontal body scrolling at 320px.

Exit criteria: no page-level fixed palette or gradient remains, every route has one `h1`, and loading, empty, error, and success states use the same visual and announcement patterns.

### Phase 4: verification and polish

Run keyboard-only, 200 percent zoom, 320px width, light theme, dark theme, and reduced-motion checks. Add seeded authenticated visual baselines for both themes. Repeat the main flows with a screen reader, focusing on login, file opening, sharing, workspace roles, API key reveal/copy/revoke, and destructive confirmations.

## Acceptance checklist

- [ ] The application uses the same palette, type hierarchy, radii, and motion tokens as the static site.
- [ ] Every route has one visible `h1` and a logical heading outline.
- [ ] Every icon-only control has a concise accessible name.
- [ ] Every folder, demo, carousel control, theme switch, and dialog is usable with a keyboard.
- [ ] Focus is visible, unobscured by sticky chrome, and restored after dialogs and drawers close.
- [ ] Text and action colors pass contrast checks in both themes.
- [ ] Primary button text, links, focus rings, charts, and destructive states use semantic accent roles.
- [ ] Body text is weight 500, not 700, and product headings never exceed weight 700.
- [ ] Datatype is self-hosted and preloaded.
- [ ] No background gradients remain outside purposeful media treatments.
- [ ] No `transition: all` remains.
- [ ] Reduced motion stops autoplay, travel, and blur animations.
- [ ] Loading states resemble the page they replace and announce status.
- [ ] Empty states explain the next action and provide it when the user has permission.
- [ ] Errors are inline, specific, and focus the affected field where applicable.
- [ ] 320px layouts, 200 percent zoom, long names, empty stores, quota limits, and permission-restricted states are checked.

## Audit limits

The current static site was reviewed from its deployed source in `static-site/`, including `landing.html`, `legal.css`, and the Docker packaging. All product application routes, pages, shared components, theme providers, and global styles were reviewed in source. The application login route was rendered for this audit. Authenticated screens were not exercised against a seeded account with representative data, and no live screen-reader session was available. Those checks belong in Phases 1 and 4 before the refactor is considered complete, especially for long file names, large member lists, and permission-dependent controls.
