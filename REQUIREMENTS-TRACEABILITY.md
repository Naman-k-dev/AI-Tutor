# Requirements Traceability Matrix (RTM)

| ID | Requirement | Module / Verification |
|---|---|---|
| REQ-01 | Official Concept Card (`[3,8,12,17,23,31,38,42,56]`, target `31`, 5 explanation checkpoints) | `concept-card.ts`, `reference-solution.ts` |
| REQ-02 | Max 3 turns, max 2 hints, max 1 clarification (Turn 1 only); clarification limits hints to 1 | `state-machine.ts` + Vitest |
| REQ-03 | Every submitted message (empty, off-topic, injection, solution request) consumes 1 turn; network retry deduplicated | `state-machine.ts`, `session-token.ts` + Vitest |
| REQ-04 | Turn 3 invalid/off-topic/incomplete enforces final-turn completion + canonical reveal; no Turn 4 / Hint 3 / Clarification 2 | `state-machine.ts` + Vitest |
| REQ-05 | Show Solution control + standalone natural-language solution request reveals canonical solution & ends run; injections cannot bypass | `state-machine.ts`, `reveal-policy.ts` + Vitest |
| REQ-06 | Server-side Gemini Flash (`GEMINI_MODEL`) with separated prompt layers & Zod structured output; 1 bounded repair; labeled fallback on provider failure | `gemini-adapter.ts`, `tutor-prompt.ts` + Vitest |
| REQ-07 | Central reveal policy: no canonical trace/index/inspection count in client bundle or pre-reveal responses/3D | `reveal-policy.ts` + Vitest + bundle check |
| REQ-08 | Misconception intelligence (12 categories) & targeted Socratic hints | `tutor-schemas.ts`, `gemini-adapter.ts` + Vitest |
| REQ-09 | Deterministic understanding labels (`Demonstrated Understanding`, `Developing`, `Getting Started`) + 1 next-step | `state-machine.ts` + Vitest |
| REQ-10 | Start New Run full reset + stale `runId` rejection + single-flight submission | `session-token.ts`, UI + Vitest/Playwright |
| REQ-11 | Three.js 9-block lab + neutral pre-reveal state + post-run replay + WebGL fallback + reduced motion | `LabCanvas.tsx`, `ArrayFallback2D.tsx` + Playwright |
| REQ-12 | Premium Midnight Navy (`#080D17`) UI, responsive desktop/mobile, keyboard accessible, no auth/login/secrets | `page.tsx`, `globals.css` + Playwright |
