// Design-system audit: `npm run audit:ui [path-filter]`. Enforces the Panelo Pro style
// (Task Board shell, Issue Tracker parts) that src/app/(main)/dashboard/_components/page-chrome.tsx
// encodes, so screens cannot drift apart. Exit code 1 when any error-level rule fires.
// Suppress a deliberate exception with `ui-audit-ignore: <reason>` in a comment on the same or previous line.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const SCAN = ["src/app/(main)", "src/components/not-found-view.tsx"];
const KIT = ["dashboard/_components/page-chrome.tsx", "components/ui/", "lib/utils.ts"];
const filter = process.argv[2] ?? "";

const RULES = [
  {
    id: "icon-set",
    level: "error",
    test: (l) => /from "lucide-react"/.test(l),
    fix: "Icons are @keyline-icons/react, as in the Pro blocks.",
  },
  {
    id: "static-shadow",
    level: "error",
    test: (l) => /\bshadow-(sm|md|lg|xl|2xl)\b/.test(l),
    fix: "Flat surfaces. The only shadows are `popup` (menus, popovers, hover cards) and `current` from page-chrome.",
  },
  {
    id: "transition-all",
    level: "error",
    test: (l) => /\btransition-all\b/.test(l),
    fix: "Name the properties: transition-[opacity,translate] etc., with motion-reduce:transition-none.",
  },
  {
    id: "ease-in",
    level: "error",
    test: (l) => /\bease-in\b(?!-)/.test(l),
    fix: "Responses use ease-[cubic-bezier(0.23,1,0.32,1)] or ease-out; panels use DRAWER. Never ease-in.",
  },
  {
    id: "palette-colour",
    level: "error",
    test: (l) =>
      /\b(bg|text|border|fill|stroke|ring|from|to|via|outline|divide)-(red|green|blue|orange|amber|yellow|purple|violet|pink|emerald|teal|cyan|sky|indigo|rose|lime|fuchsia|zinc|gray|slate|neutral|stone)-\d{2,3}\b/.test(
        l,
      ),
    fix: "Greys are foreground at an alpha; colour comes from the tone tokens (bg-tone-blue-solid, text-tone-green-fg…) or chart-1..5.",
  },
  {
    id: "raw-colour",
    level: "error",
    test: (l) =>
      /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-zA-Z])/.test(l.replace(/href="#[^"]*"|#\d{3,5}\b/g, "")) &&
      /className|style|fill|stroke|color/.test(l),
    fix: "No hex in components; use tokens.",
  },
  {
    id: "font-bold",
    level: "error",
    test: (l) => /\bfont-(bold|extrabold|black)\b/.test(l),
    fix: "Weights are regular, medium and semibold only.",
  },
  {
    id: "card-import",
    level: "error",
    test: (l) => /components\/ui\/card"/.test(l),
    fix: "No ui Card; use statCard / boardCard or plain rows.",
  },
  {
    id: "gradient",
    level: "warn",
    test: (l) => /\bbg-(linear|radial|conic|gradient)-/.test(l),
    fix: "No gradients on surfaces; only masks and chart fills.",
  },
  {
    id: "rounded-full",
    level: "warn",
    test: (l) => /\brounded-full\b/.test(l),
    fix: "rounded-full is for group pills, dots and status glyphs only; faces are rounded-[5px], chips rounded-md.",
  },
  {
    id: "live-clock",
    level: "warn",
    test: (l) => /new Date\(\)/.test(l),
    fix: "Displayed dates come from DEMO_NOW (@/lib/demo-clock) so every screen shares one day. Event handlers stamping new records are fine.",
  },
];

function walk(path, out) {
  const full = join(ROOT, path);
  const stat = statSync(full);
  if (stat.isFile()) {
    if (/\.(tsx|ts)$/.test(full)) out.push(full);
    return;
  }
  for (const name of readdirSync(full)) walk(join(path, name), out);
}

const files = [];
for (const path of SCAN) walk(path, files);

const hits = [];
for (const file of files) {
  const rel = relative(ROOT, file);
  if (KIT.some((kit) => rel.includes(kit))) continue;
  if (filter && !rel.includes(filter)) continue;
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, index) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    const ignored = /ui-audit-ignore/.test(line) || /ui-audit-ignore/.test(lines[index - 1] ?? "");
    if (ignored) return;
    for (const rule of RULES)
      if (rule.test(line, lines[index - 1] ?? ""))
        hits.push({ rule, rel, n: index + 1, line: line.trim().slice(0, 140) });
  });
}

let errors = 0;
for (const rule of RULES) {
  const list = hits.filter((hit) => hit.rule === rule);
  if (!list.length) continue;
  if (rule.level === "error") errors += list.length;
  console.log(`\n[${rule.level}] ${rule.id} — ${list.length}  (${rule.fix})`);
  for (const hit of list) console.log(`  ${hit.rel}:${hit.n}  ${hit.line}`);
}
console.log(`\n${errors} error(s), ${hits.length - errors} warning(s)`);
process.exit(errors ? 1 : 0);
