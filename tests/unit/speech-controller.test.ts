import { describe, expect, it } from "vitest";
import {
  closeDictationSession,
  createDictationSession,
  processRecognitionEvent,
} from "@/lib/speech-controller";

describe("SpeechDictationController (Phase 1 Duplication Fix & Regression)", () => {
  it("1. Interim result followed by the same final result commits the sentence once", () => {
    let s = createDictationSession(1, "");
    const interim = processRecognitionEvent(s, 1, {
      resultIndex: 0,
      results: [{ isFinal: false, 0: { transcript: "I start at low zero" } }],
    });
    s = interim.nextState;
    expect(interim.committedComposerText).toBe("");
    expect(interim.interimPreview).toBe("I start at low zero");

    const final = processRecognitionEvent(s, 1, {
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "I start at low zero" } }],
    });
    expect(final.committedComposerText).toBe("I start at low zero");
    expect(final.interimPreview).toBe("");
  });

  it("2. Cumulative recognition events using resultIndex do not re-append earlier segments", () => {
    let s = createDictationSession(1, "");
    s = processRecognitionEvent(s, 1, {
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "low is 0" } }],
    }).nextState;

    const ev2 = processRecognitionEvent(s, 1, {
      resultIndex: 1,
      results: [
        { isFinal: true, 0: { transcript: "low is 0" } },
        { isFinal: true, 0: { transcript: "and high is 8" } },
      ],
    });
    expect(ev2.committedComposerText).toBe("low is 0 and high is 8");
  });

  it("3. Multiple finalized transcript segments in one event commit in order once", () => {
    const s = createDictationSession(1, "");
    const res = processRecognitionEvent(s, 1, {
      resultIndex: 0,
      results: [
        { isFinal: true, 0: { transcript: "first mid is 4" } },
        { isFinal: true, 0: { transcript: "value is 23" } },
        { isFinal: true, 0: { transcript: "update low to 5" } },
      ],
    });
    expect(res.committedComposerText).toBe(
      "first mid is 4 value is 23 update low to 5"
    );
  });

  it("4. Repeated delivery of an already processed final index is ignored", () => {
    let s = createDictationSession(1, "");
    s = processRecognitionEvent(s, 1, {
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "target is 31" } }],
    }).nextState;

    const dup = processRecognitionEvent(s, 1, {
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "target is 31" } }],
    });
    expect(dup.committedComposerText).toBe("target is 31");
  });

  it("5. Revising interim results updates preview without duplicating committed text", () => {
    let s = createDictationSession(1, "Initial:");
    const r1 = processRecognitionEvent(s, 1, {
      resultIndex: 0,
      results: [{ isFinal: false, 0: { transcript: "low" } }],
    });
    s = r1.nextState;
    expect(r1.interimPreview).toBe("low");
    expect(r1.committedComposerText).toBe("Initial:");

    const r2 = processRecognitionEvent(s, 1, {
      resultIndex: 0,
      results: [{ isFinal: false, 0: { transcript: "low equals 0" } }],
    });
    s = r2.nextState;
    expect(r2.interimPreview).toBe("low equals 0");
    expect(r2.committedComposerText).toBe("Initial:");

    const r3 = processRecognitionEvent(s, 1, {
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "low equals 0" } }],
    });
    expect(r3.committedComposerText).toBe("Initial: low equals 0");
  });

  it("6. Two consecutive dictation sessions preserve session 1 and append session 2 once", () => {
    let s1 = createDictationSession(1, "");
    const r1 = processRecognitionEvent(s1, 1, {
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "First sentence." } }],
    });
    s1 = closeDictationSession(r1.nextState);

    const s2 = createDictationSession(2, r1.committedComposerText);
    const r2 = processRecognitionEvent(s2, 2, {
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "Second sentence." } }],
    });
    expect(r2.committedComposerText).toBe("First sentence. Second sentence.");
  });

  it("7. Delayed final event before close commits; after close is ignored", () => {
    const s = createDictationSession(1, "");
    const delayed = processRecognitionEvent(s, 1, {
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "final phrase" } }],
    });
    expect(delayed.committedComposerText).toBe("final phrase");

    const closed = closeDictationSession(delayed.nextState);
    const afterClose = processRecognitionEvent(closed, 1, {
      resultIndex: 1,
      results: [
        { isFinal: true, 0: { transcript: "final phrase" } },
        { isFinal: true, 0: { transcript: "too late" } },
      ],
    });
    expect(afterClose.committedComposerText).toBe("final phrase");
  });

  it("8. Cancel / stale sessionId events are discarded", () => {
    const s1 = closeDictationSession(createDictationSession(1, "typed"));
    const stale = processRecognitionEvent(s1, 1, {
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "stale words" } }],
    });
    expect(stale.committedComposerText).toBe("typed");

    const s2 = createDictationSession(2, "typed");
    const wrongSession = processRecognitionEvent(s2, 1, {
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "from old session" } }],
    });
    expect(wrongSession.committedComposerText).toBe("typed");
  });

  it("9. Existing manually typed text is preserved cleanly", () => {
    const s = createDictationSession(1, "My trace:");
    const r = processRecognitionEvent(s, 1, {
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "mid is 4" } }],
    });
    expect(r.committedComposerText).toBe("My trace: mid is 4");
  });

  it("10. Intentionally repeated spoken words are preserved verbatim", () => {
    const s = createDictationSession(1, "");
    const r = processRecognitionEvent(s, 1, {
      resultIndex: 0,
      results: [
        { isFinal: true, 0: { transcript: "low five low five" } },
      ],
    });
    expect(r.committedComposerText).toBe("low five low five");
  });

  it("11. Strict Mode mount/cleanup simulation isolates session instances", () => {
    const mount1 = createDictationSession(1, "Draft");
    const unmounted1 = closeDictationSession(mount1);
    const mount2 = createDictationSession(2, "Draft");
    const staleFromMount1 = processRecognitionEvent(mount2, unmounted1.sessionId, {
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "leak" } }],
    });
    expect(staleFromMount1.committedComposerText).toBe("Draft");
  });

  it("12. Final-only compatibility mode suppresses interim preview and still commits final", () => {
    let s = createDictationSession(1, "");
    const interim = processRecognitionEvent(
      s,
      1,
      {
        resultIndex: 0,
        results: [{ isFinal: false, 0: { transcript: "testing" } }],
      },
      true
    );
    s = interim.nextState;
    expect(interim.interimPreview).toBe("");
    expect(interim.committedComposerText).toBe("");

    const final = processRecognitionEvent(
      s,
      1,
      {
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: "testing" } }],
      },
      true
    );
    expect(final.committedComposerText).toBe("testing");
  });
});
