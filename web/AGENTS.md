# AGENTS.md

Guidance for coding agents working on **Panelo**, a Next.js 16 admin dashboard template (React 19, TypeScript, Tailwind CSS v4, shadcn/ui on Base UI). This is the **Base UI edition**.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Ground rules

- `src/components/ui/` holds shadcn/ui's official `base-nova` components, built on **Base UI** (`@base-ui/react`). Treat them as read-only: style and compose them where they're used, and read a wrapper's source before relying on it. Panelo changes are marked `// Panelo:` (Popover `anchor`, DropdownMenu `collisionPadding`, the Toaster's theme), and `chart.tsx` and `src/hooks/use-mobile.ts` are Panelo's own.
- Before touching Base UI code, read the component's page in `node_modules/@base-ui/react/docs/react/components/` (and `handbook/` for composition, styling and animation). Compose with `render` (never `asChild`); a `render` that is not a native button needs `nativeButton={false}`. Menu items use `onClick`, not `onSelect`, and a menu label must sit inside its `DropdownMenuGroup`. Style from Base UI state attributes (`data-open`, `data-checked`, `data-highlighted`, `data-starting-style`, …), never Radix ones.
- Popups render in portals above the `isolate` app root in `src/app/layout.tsx`. Tooltips are visual only, so every control needs its own accessible name.
- For anything shadcn-related (components, composition, registries, presets, `components.json`) use the shadcn skill. Missing? `npx skills add shadcn/ui`. Its rules aren't repeated here.
- npm is the package manager. Don't add a dependency for something a few lines or an installed package already covers.
- No test suite exists yet. Only run `build`, `lint` or `check` when the user asks for that validation.

## Where code lives

Code stays next to the route that owns it and only moves to a shared folder once a second feature needs it.

| What | Where |
| --- | --- |
| Dashboard screen | `src/app/(main)/dashboard/<screen>/page.tsx` |
| That screen's components, data, schemas | `src/app/(main)/dashboard/<screen>/_components/` |
| Pieces shared across dashboard screens | `src/app/(main)/dashboard/_components/` |
| App-wide components | `src/components/` |
| Hooks and helpers | `src/hooks/`, `src/lib/` |
| Theme presets (CSS) and their generated index | `src/styles/presets/`, `src/lib/preferences/presets.ts` |
| Sidebar navigation | `src/navigation/sidebar/sidebar-items.ts` |

## Building a screen

**Start from what exists.** The template follows two Panelo Pro blocks: the Task Board Dashboard (shell, greeting, stat cards, view tabs, kanban) and the Issue Tracker (status-grouped lists, filter chips, side panel). The layout already draws the grey ground, the sidebar, the top bar and the white sheet; a page only renders what goes inside the sheet.

**One page kit.** Every screen is built from `dashboard/_components/page-chrome.tsx`: `PAGE` padding and `<PageTitle>`, `viewTab`/`viewTabBar`, `outlineButton`/`primaryButton`/`iconButton`, `pill`/`current`/`tag`/`<LabelChip>`, `<GroupPill>` + `<StatusIcon>`/`<PriorityIcon>`, `<Face>`/`<FaceStack>` (square avatars), `statCard`, `boardColumn`/`boardCard`, `sidePanel` + `propertyRow`, `<Fold>`, `<EmptyState>`, `popup`, `arrive`, `DRAWER`, `focusRing`. People, statuses, priorities, labels and contact stages live in `src/data/crm.ts`. Icons are `@keyline-icons/react`. Don't re-type those classes or add a variant on one screen; if the kit lacks something, add it there. `npm run audit:ui` flags drift (lucide icons, heavy shadows, `transition-all`, `ease-in`, palette colours, raw hex) and must report 0 errors. Demo dates come from `DEMO_NOW` in `src/lib/demo-clock.ts`.

**Structure.** `page.tsx` stays a small Server Component that composes focused pieces from `_components/`; anything interactive or browser-only goes in its own Client Component. Register the screen in the sidebar if it should be navigable.

**Design.** Settle the information hierarchy first and let it pick the widgets — cards, rows, meters, charts, tabs, empty states — trying a few arrangements before keeping the clearest. Match neighbouring screens on density, borders, radius, spacing, content width and how grids collapse on small screens. When working from a screenshot, follow its layout, hierarchy and spacing closely, but build it from project components.

**Colour.** Semantic theme tokens for surfaces and text, greys as `foreground` at an alpha, and the `tone-*` tokens (violet, green, blue, cyan, orange, yellow: `-bg`, `-border`, `-fg`, `-solid`) for status, people and labels, so every screen works in light, dark and each preset. Never Tailwind palette colours or arbitrary hex, RGB, HSL or OKLCH values in components.

**Completeness.** Cover loading, empty, error, disabled and overflow states, and keep screens accessible: semantic HTML, keyboard paths, visible focus, labels and ARIA where needed.

## Code style

- Strict TypeScript with precise types; no `any`.
- Import through the `@/` aliases.
- Biome decides formatting: double quotes, semicolons, two-space indent, sorted imports, 120-column lines.
- Keep diffs to the task at hand; leave unrelated files alone.

## Commands

```bash
npm install
npm run dev               # local dev server
npm run build             # production build
npm run lint              # biome lint
npm run format            # biome format --write
npm run check             # lint + format check
npm run check:fix         # apply fixes
npm run generate:presets  # rebuild the preset index from src/styles/presets
```

## Commits and pull requests

Conventional prefixes (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`). Attach screenshots for new screens or visible changes, including mobile and dark mode when they differ, and call out any new shared pattern or dependency in the PR description.
