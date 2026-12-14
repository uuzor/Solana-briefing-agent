# Delivery & format spec — how we present the brief (with evidence)

"Delivery" = information architecture + formatting per channel. The rule: **one accurate line per
item, detail on demand, never a wall of text.** Below is the evidence, then the spec per channel.

## 0. Evidence base (what the research says)
| Claim | Source | Number |
|---|---|---|
| People scan, they don't read | NN/g, *How Users Read on the Web* | **79% scan**; only **16%** read word-by-word |
| Concise + scannable copy is dramatically better | NN/g (same) | concise **+58%** usability, scannable **+47%**, combined **+124%** |
| Front-load the first words | NN/g, *F-Shaped Pattern* | users see the **first 2 words** → put the info there |
| Most important thing first | NN/g, *Inverted Pyramid* | who/what/when/where/why **first**, details after |
| Defer detail to a second layer | NN/g, *Progressive Disclosure* | advanced/rare info → secondary screen |
| Notifications must be valuable, rare, controllable | NN/g, *Push Notifications* | don't send bursts; say what they're about; easy off; frequency control |
| Push CTR is low (single digit) | Pushwoosh benchmarks | e‑commerce **3.78%/3.05%**, fintech **2.84%/2.09%**, media **1.69%/0.83%** |
| Email newsletter engagement | GetResponse benchmarks | newsletter open **40.08%**, CTR **3.84%**, CTOR **8.62%**, unsub **0.15%** |
| Triggered beats generic | GetResponse / Omnisend | triggered open **45.38%** vs newsletter 40.08%; automated **+52% open, +332% clicks** |
| Mobile dominates email | Campaign Monitor | **61%** of opens on mobile → short subject lines |
| Telegram hard limits | Telegram Bot API | message **1–4096 chars**; photo caption **0–1024**; `MarkdownV2` via `parse_mode`; **no tables** |

Implication: the value must be **in the message itself**, not behind a click. Clicks are a bonus
(≈3–4%), so every item needs a self-contained one-liner.

## 1. Channel roles
| Channel | Job | Cadence | Format |
|---|---|---|---|
| **Telegram** (primary) | real-time + daily nudge, where crypto users live | event-driven + 1 daily | 1 short message + 1 image + 2 buttons |
| **Email** | daily/weekly digest, shareable, SEO-free depth | daily or weekly | ~150–250 words, 3–5 sections |
| **Web** (canonical) | full brief, citations, share link | on demand | progressive disclosure |

## 2. The core pattern: "one-line verdict per item"
Every item renders as: **`symbol · one-line verdict (number) · why (one line)`** and, only on web,
an expandable citation.
```
SOL · −3.1% since the ETF-outflow headline · 49% of your wallet
TSLAx · +0.9% · Ondo issuer, 0.4% spread to xStock
BONK · +5.7% · ⚠ top-10 hold 84% (risk)
```
No paragraphs. The LLM writes the one-line "why" from structured metrics; it never emits a number.

## 3. Telegram spec (primary)
- **≤ ~800 chars** (well under 4096); one message per brief, never a burst.
- `parse_mode=MarkdownV2`; **no tables** (unsupported) → bullets only; escape reserved chars.
- **One image** (7-day sparkline of the wallet) as the photo; **caption ≤1024 chars**.
- **Two inline buttons**: `Full brief →` (deep link) and `Mute 24h`.
- Always end with `Data by CoinGecko API` + `as of HH:MM UTC`.

Example message:
```
🟢 *Your wallet · 08:00 UTC*
$12,480 · +2.4% today

*Why it moved*
• SOL −3.1% after ETF-outflow headline (49%)
• TSLAx +0.9% · Ondo, 0.4% spread
• BONK +5.7% · ⚠ top-10 hold 84%

*Watch*
• 2 new tokens · 1 failed safety check

[Full brief →]   [Mute 24h]
Data by CoinGecko API · as of 08:00 UTC
```

## 4. Email spec
Structure (top to bottom), ~150–250 words total:
1. **Subject** — front-loaded, short for mobile (e.g. `SOL −3.1% after ETF outflows`).
2. **Preheader** — one line: `Your wallet −2.8%. TSLAx up, BONK risk.`
3. **Hero** — the one-line verdict + big number + sparkline image.
4. **3–5 sections** (Movers · RWA · Safety · News) — each: a **bold one-line takeaway**, a tiny
   sparkline/badge, one line of "why", and one link.
5. **One primary CTA** (`Open full brief`). Secondary links inline per section.
6. **Footer** — as-of time, `Data by CoinGecko API`, one-click mute/preferences.

Why: newsletter open ~40%, CTR ~3.8% → don't make the email a teaser; make it the product.
Triggered/alerts get higher engagement (45% open) → send on **material moves**, not just the clock.

## 5. Web spec (canonical, shareable)
- Same `Brief` JSON; **progressive disclosure**: summary + section one-liners visible, citations and
  full tables expand on click.
- Inline citation superscripts (`¹`) → popover with endpoint/params/fetched_at.
- RWA issuer comparison is a **small table** here (web-only; never in Telegram).
- "Share this brief" public link; `Data by CoinGecko API` footer.

## 6. Visual language
- **Sparklines** (7d) for any series — tiny, scannable, no axes.
- **Chips/badges** for safety: `GT 98`, `⚠ mint authority`, `top-10 84%`.
- **One accent colour** for direction (green/red), rest neutral; never colour-only signals.
- Numbers formatted: `$12,480` (not `$12480.22`), `−3.1%`, always with the `as of` time.

## 7. Retention playbook
1. **Event-triggered > scheduled** — alert when a held token moves > X% or liquidity is pulled
   (triggered emails 45% open vs 40%; automated +52% open / +332% clicks).
2. **One action per message** — push CTR is ~2–4%; don't split attention.
3. **Frequency control + easy mute** — NN/g: give control over frequency and relevancy; don't burst.
4. **Morning habit + "since yesterday" delta** — inverted pyramid, front-loaded change.
5. **Weekly recap** — re-engage lapsed users with a "what you missed" digest.
6. **Progressive disclosure** — depth available but never forced.

## 8. Anti-patterns (these kill it)
- Walls of text / paragraphs in Telegram or email.
- Tables in Telegram (unsupported) or wide tables in email (breaks on mobile).
- Burst notifications (NN/g: don't send in bursts).
- Requiring a click to get the value (CTR is only ~3–4%).
- Generic market news not tied to the user's wallet.
- Hiding the "as of" time or the attribution.

## 9. Metrics to watch
- Telegram: button CTR, mute/snooze rate, D7/D30 active.
- Email: open (target ≈40%), CTR (≈3.8%), unsubscribe (<0.15%).
- Web: brief completion, citation opens, shares.
- Product: time-to-first-action, alerts-per-week per user (cap), retention D7/D30.

## 10. Sources
- NN/g: How Users Read on the Web · F-Shaped Pattern · Inverted Pyramid · Progressive Disclosure ·
  Push Notifications (nngroup.com/articles/…)
- Telegram Bot API: sendMessage (1–4096), sendPhoto (0–1024), formatting options (MarkdownV2)
- GetResponse Email Marketing Benchmarks · Omnisend Email Statistics · Pushwoosh Push Benchmarks ·
  Campaign Monitor (benchmarks + email length)
