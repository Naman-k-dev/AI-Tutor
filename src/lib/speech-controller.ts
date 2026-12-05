export interface SpeechResultItem {
  isFinal: boolean;
  0?: { transcript?: string };
}

export interface SpeechResultEventLike {
  resultIndex?: number;
  results: ArrayLike<SpeechResultItem>;
}

export interface DictationSessionState {
  sessionId: number;
  baseText: string;
  committedSegments: string[];
  committedIndices: Set<number>;
  interimText: string;
  closed: boolean;
}

export function createDictationSession(
  sessionId: number,
  existingComposerText: string
): DictationSessionState {
  return {
    sessionId,
    baseText: existingComposerText,
    committedSegments: [],
    committedIndices: new Set<number>(),
    interimText: "",
    closed: false,
  };
}

function joinTranscriptParts(parts: string[]): string {
  let out = "";
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (!out) {
      out = trimmed;
    } else {
      const needsSpace = !/\s$/.test(out);
      out += (needsSpace ? " " : "") + trimmed;
    }
  }
  return out;
}

export function composeDictationText(
  baseText: string,
  committedSegments: string[]
): string {
  const dictated = joinTranscriptParts(committedSegments);
  if (!dictated) return baseText;
  if (!baseText.trim()) return dictated;
  const separator = /\s$/.test(baseText) ? "" : " ";
  return `${baseText}${separator}${dictated}`;
}

/**
 * Processes a SpeechRecognition `onresult` event safely:
 * - Ignores stale events from inactive or mismatched sessionIds.
 * - Starts from `event.resultIndex` (never re-scanning 0..N on cumulative results).
 * - Commits each finalized result index at most once.
 * - Keeps interim transcripts strictly separate from committed text.
 * - Preserves intentionally repeated spoken words verbatim.
 */
export function processRecognitionEvent(
  state: DictationSessionState,
  eventSessionId: number,
  ev: SpeechResultEventLike,
  finalOnlyMode = false
): {
  nextState: DictationSessionState;
  committedComposerText: string;
  interimPreview: string;
} {
  if (state.closed || eventSessionId !== state.sessionId) {
    return {
      nextState: state,
      committedComposerText: composeDictationText(
        state.baseText,
        state.committedSegments
      ),
      interimPreview: state.interimText,
    };
  }

  const startIndex =
    typeof ev.resultIndex === "number" && ev.resultIndex >= 0
      ? ev.resultIndex
      : 0;

  const nextCommittedSegments = [...state.committedSegments];
  const nextCommittedIndices = new Set(state.committedIndices);
  const interimParts: string[] = [];

  for (let i = startIndex; i < ev.results.length; i++) {
    const res = ev.results[i];
    if (!res) continue;
    const rawTranscript = res[0]?.transcript ?? "";
    if (!rawTranscript.trim()) continue;

    if (res.isFinal) {
      if (!nextCommittedIndices.has(i)) {
        nextCommittedIndices.add(i);
        nextCommittedSegments.push(rawTranscript.trim());
      }
    } else if (!finalOnlyMode) {
      interimParts.push(rawTranscript.trim());
    }
  }

  const nextInterim = finalOnlyMode ? "" : joinTranscriptParts(interimParts);
  const nextState: DictationSessionState = {
    ...state,
    committedSegments: nextCommittedSegments,
    committedIndices: nextCommittedIndices,
    interimText: nextInterim,
  };

  return {
    nextState,
    committedComposerText: composeDictationText(
      nextState.baseText,
      nextState.committedSegments
    ),
    interimPreview: nextInterim,
  };
}

export function closeDictationSession(
  state: DictationSessionState
): DictationSessionState {
  return {
    ...state,
    interimText: "",
    closed: true,
  };
}
