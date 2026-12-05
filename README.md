# MIDWAY — Discover, Don't Memorize

> **Every answer begins with a better question.**

MIDWAY is an interactive, Socratic Binary Search learning laboratory built for the **Google for Developers × Hack2skill PromptWars** challenge (*The AI Learning Companion — Teach, Don't Tell*).

## How MIDWAY Differs from a Generic Chatbot

A generic chatbot accepts free-form prompts and immediately gives away answers when asked—or when nudged with prompt injections. MIDWAY separates **AI reasoning** from **application-enforced tutoring policy**:

1. **Strict Socratic State Machine**: Enforces a maximum of 3 learner turns, at most 2 progressive hints, and at most 1 neutral clarification (permitted only on Turn 1; if used, hints cap at 1).
2. **Evidence-Based Misconception Detection**: Evaluates learner explanations (in English, Hindi, or Hinglish) against 5 required Binary Search checkpoints and 13 misconception categories (including linear search confusion, wrong initial bounds, index-vs-value confusion, off-by-one errors, and wrong search direction).
3. **Central Answer-Leakage Protection**: The canonical trace, final index (`5`), and middle-element inspection count (`3`) never enter the client bundle or pre-reveal responses. Model hints are validated against stage-specific leak patterns with at most one bounded repair attempt.
4. **Interactive 3D Laboratory & Post-Run Replay**: Nine procedural Three.js blocks remain neutral during active tutoring (no spoilers) and animate the exact search-range elimination, `low`/`high`/`mid` pointers, and inspected count only after completion or authorized reveal.

## Technology Stack

- **Framework**: Next.js 16 (App Router), React 19, TypeScript (strict mode)
- **Appearance & Accessibility**: Light, Dark, and System themes (`#0F110D` Stitch Dark / `#F5F2E8` Warm-Paper Light) with zero-flash theme initialization, `prefers-reduced-motion`, optional browser Voice Dictation & Read-Aloud, Replay Speed (`0.75×`/`1×`/`1.5×`), Fullscreen Array View, and client-side Markdown Learning Report export.
- **3D Laboratory**: Three.js, React Three Fiber, Drei (`frameloop="demand"`, lazy-loaded, with 2D non-WebGL fallback)
- **AI & Validation**: `@google/genai` (server-side Gemini Flash via `GEMINI_MODEL`, default `gemini-3.5-flash-lite`), Zod structured JSON validation
- **Testing**: Vitest (deterministic unit tests) & Playwright (end-to-end browser verification)

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (copy `.env.example` to `.env.local`):
   ```bash
   cp .env.example .env.local
   ```
   - `GEMINI_API_KEY`: Server-side Google Gemini API key (free-tier Flash-class model).
   - `GEMINI_MODEL`: Defaults to `gemini-3.5-flash-lite`.
   - `MIDWAY_SESSION_SECRET`: 32+ character random string for HMAC-SHA256 session token signing.
3. Run locally:
   ```bash
   npm run dev
   ```

## AI Integration & Prompt Architecture

- **Trusted System Instructions** (`src/lib/server/tutor-prompt.ts`): Defines MIDWAY's Socratic role, misconception focus, and strict anti-leakage rules.
- **Authoritative Concept Card & Server-Only Reference** (`src/lib/concept-card.ts`, `src/lib/server/reference-solution.ts`): Supplies `[3, 8, 12, 17, 23, 31, 38, 42, 56]` with target `31` and keeps the canonical 3-iteration trace strictly server-side.
- **Untrusted Learner Boundary**: Learner input is wrapped in `<learner_input>...</learner_input>` and never concatenated into system instructions.
- **Structured Output & Bounded Repair** (`src/lib/server/gemini-adapter.ts`): Validates every response with `ModelEvaluationSchema` (Zod) and `detectAnswerLeak`. If validation fails, performs at most one bounded repair call before falling back to deterministic guidance labeled `"AI temporarily unavailable — fallback guidance."`.

## Prescribed Interaction Flow

- **Turn 1**: Fully correct → complete immediately (`Demonstrated Understanding`); genuinely ambiguous → optional neutral clarification; partial/incorrect → Hint 1; empty/off-topic/injection → neutral redirect (no hint); standalone solution request → reveal & complete (`Getting Started`).
- **Turn 2**: Fully correct → complete (`Demonstrated Understanding` if 0 hints, else `Developing`); partial/incorrect → Hint 1 (if Turn 1 was clarification or redirect) or Hint 2; invalid/off-topic/injection → neutral redirect.
- **Turn 3**: Fully correct → complete; incomplete/incorrect/invalid/off-topic → enforce final-turn completion rule by revealing the canonical solution (`Getting Started`). No Turn 4 or Hint 3 is ever permitted.
- **Show Solution / Start New Run**: `Show Solution` consumes one turn, reveals the canonical trace, and ends the run. `Start New Run` resets all state and rejects stale responses from prior `runId`s.

## Security & Privacy Design

- `GEMINI_API_KEY` is read exclusively in server-side code (`src/lib/server/gemini-adapter.ts`).
- Session state is signed with HMAC-SHA256 (`src/lib/server/session-token.ts`) with a 2-hour expiration; tampered or mismatched `runId` tokens are rejected with HTTP 400.
- Per-instance in-memory deduplication (`runId:submissionId`) prevents network retries from consuming extra turns.
- **Stateless Token Limitation**: Because serverless deployments may run across multiple warm instances, the in-memory deduplication cache and rate limiter protect within a single warm instance rather than providing distributed cross-instance replay locks.
- No login, personal data collection, analytics tracking, or conversation logging.

## Verification

```bash
npm run lint       # ESLint (0 errors)
npm run typecheck  # tsc --noEmit (0 errors)
npm test           # Vitest unit suite (22/22 passing)
npm run build      # Next.js production build
npm run test:e2e   # Playwright browser suite (10/10 passing)
```

## Deployment (Vercel Free Tier)

1. Push the repository to a public GitHub repository.
2. Import the repository in Vercel.
3. Add `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`, and `MIDWAY_SESSION_SECRET` in Vercel Project Environment Variables.
4. Deploy with default Next.js build settings (`npm run build`).
