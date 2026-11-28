# DivideAqui development guide

DivideAqui is a browser-only expense splitter built with Effect UI, Effect v4, TypeScript, Vite, Tailwind CSS v4, and i18next. It does not use React or JSX.

## Commands

- `bun install --frozen-lockfile` installs the pinned dependencies.
- `bun run dev` starts Vite.
- `bun run build` runs TypeScript and creates `dist/`.
- `bun run test` runs Vitest.
- `bun run check` checks Oxlint linting and Oxfmt formatting.
- `bun run check:fix` fixes linting and formatting.
- `bun run lint` runs Oxlint; `bun run lint:fix` applies lint fixes.
- `bun run format` formats with Oxfmt; `bun run format:check` checks formatting.

## Effect UI

`@effect/ui` and `@effect/ui-kit` are experimental snapshot packages pinned to the same commit in `package.json`. Keep their versions aligned. Read the installed packages' `AGENTS.md` and source before using an unfamiliar API; public-preview APIs change between snapshots. TypeScript requires `strict` and `exactOptionalPropertyTypes`.

- Define components with `Html.component(...).make(...)`. Models, messages, props, and events use Effect Schema.
- Keep `update` and `view` pure. Run side effects through `Command`, services, or scoped `Subscription`s.
- `src/store/AppProvider.ts` owns groups, settings, accordion state, and the selected group. Descendants declare `reads` and send typed requests with `$.send(AppProvider, ...)`.
- Keep drafts, notices, and dialog visibility in the component that owns the interaction.
- Reuse the stateless Tailwind helpers in `src/components/ui.ts`. Dialog focus, dismissal, and modality come from Effect UI Kit.
- Use native labeled controls and retain the payment-group selects as a keyboard and touch alternative to dragging.

## Data contracts

`src/types.ts` defines group, person, and item schemas. `src/lib/expenses.ts` owns expense calculations. Summary and person details must use the same calculations, including tips on positive shares only when the group's net total is positive.

`src/services/storage.ts` owns localStorage and the compressed export codec. Preserve the raw JSON keys `expense-groups`, `settings`, and `accordion-states`. Preserve version `1.0.0` zlib/base64 exports. Do not persist the selected group. Never include a PIX key in an export or accept one from an import; keep the device's existing key. Report storage errors without replacing unreadable data with defaults.

Translations belong in both `src/locales/en.json` and `src/locales/pt-BR.json`. Portuguese is the default. Keep the existing tokens in `src/theme.css` and use Tailwind utilities for component styling.

## Style and checks

Oxfmt owns formatting and import order: tabs, single quotes, no unnecessary semicolons, and parenthesized arrow arguments. Oxlint owns linting. Strict TypeScript rejects unused declarations. Fix types instead of suppressing errors with `any`, `@ts-ignore`, or `@ts-expect-error`.

Run the build, tests, and lint checks for changes. For UI changes, check the rendered app at desktop and narrow widths, including dialogs, custom splits, and dark mode. Verify existing browser data loads and exports still omit PIX keys when changing state or storage.

Use conventional commit prefixes and keep each commit to one logical change.
