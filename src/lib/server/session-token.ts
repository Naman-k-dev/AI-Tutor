import crypto from "node:crypto";
import type { ServerSessionState } from "@/lib/server/reveal-policy";

const TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

/**
 * Ephemeral fallback secret for local/serverless runs if MIDWAY_SESSION_SECRET is unset.
 * In production, set MIDWAY_SESSION_SECRET in server environment variables.
 * Note on stateless signed tokens: while HMAC signatures prevent client tampering and
 * expiration limits token lifetime, an in-memory deduplication cache only protects a single
 * warm server instance against duplicate submission replay.
 */
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString("hex");

function getSigningSecret(): string {
  return process.env.MIDWAY_SESSION_SECRET || EPHEMERAL_FALLBACK_SECRET;
}

export function signSessionToken(session: ServerSessionState): string {
  const payload = {
    exp: Date.now() + TOKEN_TTL_MS,
    session,
  };
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

export function verifySessionToken(
  token: string,
  expectedRunId?: string
): ServerSessionState | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  if (!data || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(data)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(data, "base64url").toString("utf8")
    ) as { exp?: number; session?: ServerSessionState };

    if (!parsed.exp || Date.now() > parsed.exp || !parsed.session) {
      return null;
    }
    if (expectedRunId && parsed.session.runId !== expectedRunId) {
      return null;
    }
    return parsed.session;
  } catch {
    return null;
  }
}

// Per-instance in-memory deduplication cache, concurrency lock, & rate limiting
const submissionCache = new Map<
  string,
  { timestamp: number; response: unknown }
>();
const activeRunLocks = new Set<string>();
const latestTurnByRunId = new Map<string, number>();
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

export function acquireRunLock(runId: string, tokenTurnCount: number): boolean {
  if (activeRunLocks.has(runId)) {
    return false;
  }
  const latestTurn = latestTurnByRunId.get(runId);
  if (latestTurn !== undefined && tokenTurnCount < latestTurn) {
    return false;
  }
  activeRunLocks.add(runId);
  return true;
}

export function releaseRunLock(runId: string, newTurnCount?: number): void {
  activeRunLocks.delete(runId);
  if (newTurnCount !== undefined) {
    if (latestTurnByRunId.size > 500) {
      const firstKey = latestTurnByRunId.keys().next().value;
      if (firstKey) latestTurnByRunId.delete(firstKey);
    }
    latestTurnByRunId.set(runId, newTurnCount);
  }
}

export function getCachedSubmissionResponse(
  runId: string,
  submissionId: string
): unknown | null {
  const key = `${runId}:${submissionId}`;
  const entry = submissionCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > 5 * 60 * 1000) {
    submissionCache.delete(key);
    return null;
  }
  return entry.response;
}

export function cacheSubmissionResponse(
  runId: string,
  submissionId: string,
  response: unknown
): void {
  const key = `${runId}:${submissionId}`;
  if (submissionCache.size > 500) {
    const firstKey = submissionCache.keys().next().value;
    if (firstKey) submissionCache.delete(firstKey);
  }
  submissionCache.set(key, { timestamp: Date.now(), response });
}

export function checkRateLimit(clientKey: string, maxPerMinute = 40): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(clientKey);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(clientKey, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= maxPerMinute) {
    return false;
  }
  entry.count += 1;
  return true;
}
