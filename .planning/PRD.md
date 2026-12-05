# MIDWAY — Product Requirements Document (PRD)

**Brand:** MIDWAY — Discover, Don't Memorize  
**Tagline:** Every answer begins with a better question.  
**Challenge:** Google for Developers × Hack2skill PromptWars — The AI Learning Companion — Teach, Don't Tell.

## Product Scope
An interactive, cinematic Binary Search learning laboratory where learners explain their reasoning on `[3, 8, 12, 17, 23, 31, 38, 42, 56]` (target `31`), receive misconception-aware Socratic guidance powered by Gemini Flash, and visualize their understanding in a 3D laboratory with post-run reasoning replay.

## Architecture Modules
1. `src/lib/concept-card.ts` — Authoritative Binary Search concept card (client-safe) & `src/lib/server/reference-solution.ts` (server-only canonical trace).
2. `src/lib/tutor-schemas.ts` — Zod schemas for API requests, Gemini structured JSON output, session state, and misconceptions.
3. `src/lib/server/tutor-prompt.ts` — Separated trusted system instructions, concept card, session state, and untrusted learner data boundary.
4. `src/lib/server/reveal-policy.ts` — Central answer-leakage protection, stage-specific output sanitization, and authorized reveal gating.
5. `src/lib/server/state-machine.ts` — Application-enforced tutoring state machine (max 3 turns, max 2 hints, max 1 clarification on Turn 1, deterministic labels, turn-3 completion rule).
6. `src/lib/server/session-token.ts` — HMAC-SHA256 signed stateless expiring session tokens + in-memory single-flight / deduplication / rate-limiting store.
7. `src/lib/server/gemini-adapter.ts` — `@google/genai` server-side adapter with bounded repair attempt, timeout/quota handling, and clearly labeled deterministic fallback.
8. `src/app/api/tutor/route.ts` — Validated POST tutoring endpoint (`start`, `submit`, `reveal`).
9. `src/components/lab/*` — Midnight Navy (`#080D17`) scientific workspace, lazy-loaded Three.js/R3F 3D 9-block laboratory, 2D non-WebGL fallback, reasoning evidence panel, replay controls, and understanding summary.
