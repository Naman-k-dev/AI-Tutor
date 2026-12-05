import { NextRequest, NextResponse } from "next/server";
import { evaluateLearnerTurn } from "@/lib/server/gemini-adapter";
import { toPublicState } from "@/lib/server/reveal-policy";
import {
  acquireRunLock,
  cacheSubmissionResponse,
  checkRateLimit,
  getCachedSubmissionResponse,
  releaseRunLock,
  signSessionToken,
  verifySessionToken,
} from "@/lib/server/session-token";
import {
  applyEvaluationTurn,
  applyRevealAction,
  createInitialSession,
  getPermittedActionsForNextTurn,
} from "@/lib/server/state-machine";
import { TutorApiRequestSchema } from "@/lib/tutor-schemas";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const clientIp =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

  const maxRequestsPerMin =
    clientIp === "local" || clientIp === "127.0.0.1" || clientIp === "::1"
      ? 160
      : 60;
  if (!checkRateLimit(clientIp, maxRequestsPerMin)) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment before trying again." },
      { status: 429 }
    );
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return NextResponse.json(
      { error: "Unable to read request body." },
      { status: 400 }
    );
  }

  if (rawText.length > 16_384) {
    return NextResponse.json(
      { error: "Request payload exceeds maximum allowed size." },
      { status: 413 }
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = TutorApiRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request parameters." },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const hasKey = Boolean(process.env.GEMINI_API_KEY?.trim());

  if (input.action === "start") {
    const session = createInitialSession();
    const sessionToken = signSessionToken(session);
    return NextResponse.json({
      state: toPublicState(session, hasKey ? "live" : "fallback"),
      sessionToken,
    });
  }

  // Deduplicate network retries for the same runId + submissionId
  const cached = getCachedSubmissionResponse(input.runId, input.submissionId);
  if (cached) {
    return NextResponse.json(cached);
  }

  const session = verifySessionToken(input.sessionToken, input.runId);
  if (!session) {
    return NextResponse.json(
      { error: "Invalid, tampered, or expired session token." },
      { status: 400 }
    );
  }

  if (session.processedSubmissionIds.includes(input.submissionId)) {
    return NextResponse.json(
      { error: "Duplicate submission detected." },
      { status: 409 }
    );
  }

  if (session.completed) {
    return NextResponse.json(
      { error: "This tutoring run is already completed." },
      { status: 409 }
    );
  }

  if (!acquireRunLock(input.runId, session.turnCount)) {
    return NextResponse.json(
      {
        error:
          "A submission for this run is already in progress or superseded by a newer turn.",
      },
      { status: 409 }
    );
  }

  try {
    if (input.action === "reveal") {
      const nextSession = applyRevealAction(
        session,
        input.submissionId,
        input.preferredLanguage
      );
      const nextToken = signSessionToken(nextSession);
      const payload = {
        state: toPublicState(nextSession, hasKey ? "live" : "fallback"),
        sessionToken: nextToken,
      };
      cacheSubmissionResponse(input.runId, input.submissionId, payload);
      releaseRunLock(input.runId, nextSession.turnCount);
      return NextResponse.json(payload);
    }

    // action === "submit"
    const { nextTurn, permittedActions, nextHintLevel } =
      getPermittedActionsForNextTurn(session);

    const promptCtx = {
      nextTurnNumber: nextTurn,
      hintsUsed: session.hintsUsed,
      clarificationUsed: session.clarificationUsed,
      permittedActions,
      nextHintLevel,
      demonstratedCheckpoints: session.demonstratedCheckpoints,
      observedMisconceptions: session.observedMisconceptions,
      previousTutorMessages: session.messages
        .filter((m) => m.role === "tutor")
        .map((m) => m.content),
      history: session.messages,
      preferredLanguage: input.preferredLanguage ?? "auto",
    };

    const { evaluation, fallbackUsed } = await evaluateLearnerTurn(
      promptCtx,
      input.message
    );

    const nextSession = applyEvaluationTurn(
      session,
      input.message,
      evaluation,
      input.submissionId,
      fallbackUsed,
      input.preferredLanguage
    );

    const nextToken = signSessionToken(nextSession);
    const payload = {
      state: toPublicState(nextSession, fallbackUsed ? "fallback" : "live"),
      sessionToken: nextToken,
    };

    cacheSubmissionResponse(input.runId, input.submissionId, payload);
    releaseRunLock(input.runId, nextSession.turnCount);
    return NextResponse.json(payload);
  } catch {
    releaseRunLock(input.runId);
    return NextResponse.json(
      { error: "Unable to process tutoring request." },
      { status: 500 }
    );
  }
}
