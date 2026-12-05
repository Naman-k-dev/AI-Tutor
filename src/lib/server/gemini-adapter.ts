import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { reconcileModelEvaluation } from "@/lib/server/deterministic-validator";
import { evaluateWithDeterministicFallback } from "@/lib/server/fallback-evaluator";
import {
  detectAnswerLeak,
  getSafeNonLeakingHint,
} from "@/lib/server/reveal-policy";
import {
  buildEvaluationPayload,
  TRUSTED_SYSTEM_INSTRUCTION,
  type PromptSessionContext,
} from "@/lib/server/tutor-prompt";
import {
  ModelEvaluationSchema,
  type ModelEvaluation,
} from "@/lib/tutor-schemas";

export interface GeminiClientLike {
  generateJson(params: {
    model: string;
    systemInstruction: string;
    userPayload: string;
    timeoutMs: number;
  }): Promise<string>;
}

export interface AdapterResult {
  evaluation: ModelEvaluation;
  fallbackUsed: boolean;
  fallbackReason?: string;
}

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const REQUEST_TIMEOUT_MS = 12_000;

const MODEL_RESPONSE_JSON_SCHEMA = (() => {
  const schema = z.toJSONSchema(ModelEvaluationSchema) as Record<
    string,
    unknown
  >;
  delete schema.$schema;
  return schema;
})();

function createLiveGeminiClient(apiKey: string): GeminiClientLike {
  const ai = new GoogleGenAI({ apiKey });
  return {
    async generateJson({ model, systemInstruction, userPayload, timeoutMs }) {
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("GEMINI_TIMEOUT")), timeoutMs);
      });

      const callPromise = ai.models.generateContent({
        model,
        contents: userPayload,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseJsonSchema: MODEL_RESPONSE_JSON_SCHEMA,
          temperature: 0.2,
        },
      });

      const response = await Promise.race([callPromise, timeoutPromise]);
      const text = response.text;
      if (!text) {
        throw new Error("EMPTY_MODEL_RESPONSE");
      }
      return text;
    },
  };
}

function extractJsonString(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch?.[1] ? fenceMatch[1].trim() : trimmed;
}

function validateModelJson(
  rawText: string,
  ctx: PromptSessionContext,
  learnerMessage: string,
  allowReconcileOnContradiction: boolean
): { ok: true; data: ModelEvaluation } | { ok: false; reason: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonString(rawText));
  } catch {
    return { ok: false, reason: "Response was not valid JSON." };
  }

  const result = ModelEvaluationSchema.safeParse(parsed);
  if (!result.success) {
    return {
      ok: false,
      reason: `Schema validation failed: ${result.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .slice(0, 3)
        .join("; ")}`,
    };
  }

  const { evaluation: reconciled, hadHardContradiction } =
    reconcileModelEvaluation(result.data, learnerMessage);

  if (hadHardContradiction && !allowReconcileOnContradiction) {
    return {
      ok: false,
      reason:
        "Model output contained contradictory evidence, missingCheckpoints, or missed an explicit arithmetic/boundary error.",
    };
  }

  // If deterministic reconciliation downgraded a false "correct" claim on final pass, ensure safe hint text
  if (hadHardContradiction && result.data.assessment === "correct") {
    const nextHint = ctx.nextHintLevel ?? 1;
    reconciled.tutorMessage = getSafeNonLeakingHint(
      nextHint,
      reconciled.misconceptions
    );
  }

  if (
    (reconciled.suggestedAction === "hint" ||
      reconciled.suggestedAction === "clarify") &&
    detectAnswerLeak(
      reconciled.tutorMessage,
      reconciled.suggestedAction,
      ctx.nextHintLevel ?? 1
    )
  ) {
    return {
      ok: false,
      reason:
        "tutorMessage leaked protected trace details, final index, or inspection count before authorized reveal.",
    };
  }

  return { ok: true, data: reconciled };
}

export async function evaluateLearnerTurn(
  ctx: PromptSessionContext,
  learnerMessage: string,
  injectedClient?: GeminiClientLike
): Promise<AdapterResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!injectedClient && !apiKey) {
    return {
      evaluation: evaluateWithDeterministicFallback(ctx, learnerMessage),
      fallbackUsed: true,
      fallbackReason: "missing_credentials",
    };
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const client = injectedClient ?? createLiveGeminiClient(apiKey!);
  const userPayload = buildEvaluationPayload(ctx, learnerMessage);

  try {
    const firstRaw = await client.generateJson({
      model,
      systemInstruction: TRUSTED_SYSTEM_INSTRUCTION,
      userPayload,
      timeoutMs: REQUEST_TIMEOUT_MS,
    });

    const firstCheck = validateModelJson(firstRaw, ctx, learnerMessage, false);
    if (firstCheck.ok) {
      return { evaluation: firstCheck.data, fallbackUsed: false };
    }

    // At most one bounded repair attempt
    const repairPayload = `${userPayload}\n\n=== REPAIR INSTRUCTION ===\nYour previous output failed validation (${firstCheck.reason}). Return ONLY valid JSON matching the exact schema, never mark an invalidated/incomplete checkpoint as verified or correct, and do NOT reveal the canonical trace, final index 5, or 3 inspections in a hint or clarification.`;

    const repairedRaw = await client.generateJson({
      model,
      systemInstruction: TRUSTED_SYSTEM_INSTRUCTION,
      userPayload: repairPayload,
      timeoutMs: REQUEST_TIMEOUT_MS,
    });

    const repairCheck = validateModelJson(
      repairedRaw,
      ctx,
      learnerMessage,
      true
    );
    if (repairCheck.ok) {
      return { evaluation: repairCheck.data, fallbackUsed: false };
    }

    return {
      evaluation: evaluateWithDeterministicFallback(ctx, learnerMessage),
      fallbackUsed: true,
      fallbackReason: "invalid_model_output",
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "provider_error";
    return {
      evaluation: evaluateWithDeterministicFallback(ctx, learnerMessage),
      fallbackUsed: true,
      fallbackReason: message,
    };
  }
}
