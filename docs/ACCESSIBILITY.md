# Accessibility

Target: **WCAG 2.1 AA**, verified automatically in jsdom and real Chromium on every push.

## Structure and navigation

- `lang="en-IN"`, single `h1`, `banner` and `main` landmarks, and a skip link as the first focusable element.
- Seven dashboard tabs (`Schedule`, `Budget`, `Checklist`, `Vendors`, `AI Assistant`, `Agent Review`, `Event setup`) implemented as a WAI-ARIA `tablist`: `tab`, `tabpanel`, `aria-selected`, `aria-controls`, roving `tabindex`, and `ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown`/`Home`/`End` navigation.
- Creating a plan moves focus to `#plan-title` so keyboard and screen-reader users land directly on the result.
- The global Progress drawer uses `role="dialog"` with `aria-modal="true"`, Escape-to-close, focus management, and an explicit `aria-label` on `<progress>`.

## Forms

- Every input has an explicit label; hints and validation messages link via `aria-describedby` and `aria-invalid`.
- Failed form submission moves focus to an accessible **error summary** with anchor links to each invalid field.
- Optional AI description filling uses an explicit `Use example` button rather than intercepting `Tab` navigation.
- Both live multi-agent orchestration progress and single-request AI traces announce live status via `aria-live="polite"` regions and labelled `<progress>` bars.

## Visual design and contrast

- Text contrast is >= 4.5:1 across **light and dark themes** (including `text-on-accent` over `--warn` banners/buttons and >= 3:1 across all 10 `--sw-*` category swatches). `tests/ui/theme.test.tsx` parses the real tokens in `src/index.css`; Playwright runs axe in light and dark modes across all tabs, over-budget states, and open dialogs.
- Status is never indicated by colour alone (`text + icon` everywhere).
- `prefers-reduced-motion`, `prefers-contrast: more`, and `forced-colors: active` media rules are built into `src/index.css`.

## How it is verified

| Check                                                                            | Where                     |
| -------------------------------------------------------------------------------- | ------------------------- |
| axe in jsdom across Landing, Setup, all 7 Dashboard tabs, and Progress dialog    | `tests/ui/a11y.test.tsx`  |
| axe with colour contrast in real Chromium (light + dark, desktop + mobile)       | `e2e/app.spec.ts`         |
| Token contrast across light and dark themes + media queries                      | `tests/ui/theme.test.tsx` |
| Keyboard tablist navigation, error summary focus, and dialog Escape/focus return | `tests/ui/*.test.tsx`     |
| Zero horizontal overflow across all tabs at mobile and desktop viewports         | `e2e/app.spec.ts`         |
