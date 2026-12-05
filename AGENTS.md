# AGENTS.md

Instructions for coding agents (including the Ralph loop in `scripts/ralph-loop.sh`).

## 1. Sources of truth
- `SPEC.md`: what to build (data contracts, requirements, licences). 
- `BACKLOG.md`: what to build next. One task = one table row with a `[ ]` / `[x]` checkbox.
- `RESEARCH_REDHAT_MAPPING.md`: Red Hat catalogue and control mapping research (input to NIS-040/041).
- `ENISA_Technical_implementation_guidance_…pdf`: authoritative content source (CC BY 4.0). Do not commit third-party copies of other content (see SPEC §7b).

## 2. Working rules
1. Do exactly **one** unblocked backlog task per session. Do not start a second one.
2. Skip rows marked **(HUMAN)**. Never tick them.
3. Respect SPEC constraints: zero backend, no runtime network calls, no CDNs, classic `<script>` tags (no ES modules, no `fetch` for data, SPEC §2.5), user text rendered with `textContent` only, relative paths.
4. Keep the survey vendor-neutral. No Red Hat names in `data/nis2-assessment.json` or in Tabs 1–2.
5. Never invent Red Hat product claims. Use `RESEARCH_REDHAT_MAPPING.md`. Mark every mapping `status: "proposed"`. Only the owner sets `verified`.
6. ENISA-derived text must carry the attribution from SPEC §7b.
7. Prefer small, dependency-free code. Node is used only for tooling (build, tests). Runtime code has zero dependencies except the vendored Chart.js.
8. Tests: use Node's built-in runner (`node --test`) for unit and schema tests. Use Playwright for E2E once NIS-080 exists.
9. Do not edit SPEC.md except to record a decision or fix an error you found. Put the reason in the commit message.

## 3. Commands (created by NIS-002 / NIS-004; keep these names stable)
| Command | Purpose |
|---|---|
| `npm test` | Unit, schema and data tests |
| `npm run lint` | Lint and the neutrality check |
| `npm run build:data` | Generate `data/generated/*.js` from `data/*.json` (commit the result) |
| `npm run test:e2e` | Playwright E2E (against `file://` and a static server) |
| `npm run gate` | `lint && test && build:data && git diff --exit-code data/generated && test:e2e` (the full gate) |

Before these exist, NIS-002 and NIS-004 create them. Until `npm run gate` exists, the gate step is skipped.

## 4. Definition of done for a task
- Acceptance criteria in the backlog row are met and covered by a test where practical.
- `npm test` and `npm run lint` pass for touched code (once they exist).
- The row's checkbox is changed to `[x]`.
- One commit with message `feat(NIS-xxx): short summary` (or `fix`, `docs`, `chore`). Push only if a remote named `origin` exists.
- Final reply: 3–6 lines (what changed, tests run, what is next).

## 5. Gate (run after a batch)
Run `npm run gate`. Fix regressions in the code, not by weakening tests. Commit fixes as `fix(gate): …`.

## 6. When stuck
- If a task needs a human decision, append a dated line to "Blocked / notes" in `BACKLOG.md`, leave the checkbox open and stop. Do not guess on licences, legal text or Red Hat claims.
- If every remaining task is **(HUMAN)** or blocked, print exactly `RALPH_DONE` on its own line as the last line of the reply.
