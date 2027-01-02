// Backward-compatible parser for turns.segments JSON column:
// - Legacy rows store a plain Segment[] array.
// - New rows store { segments, outfitId, action, se } so no SQLite schema migration is needed.
import { resolveSe, type SeCue } from "./se";
import type { Segment } from "./talk";

export type StoredTurnPayload = {
  segments: Segment[];
  outfitId?: string | null;
  action?: string | null;
  se?: SeCue | null;
};

export type ParsedTurnPayload = {
  segments: Segment[] | null;
  outfitId: string | null;
  action: string | null;
  se: SeCue | null;
};

export function parseTurnPayload(json: string | null): ParsedTurnPayload {
  if (!json) return { segments: null, outfitId: null, action: null, se: null };
  try {
    const parsed: unknown = JSON.parse(json);
    if (Array.isArray(parsed)) {
      return { segments: parsed as Segment[], outfitId: null, action: null, se: null };
    }
    if (parsed && typeof parsed === "object" && "segments" in parsed) {
      const obj = parsed as StoredTurnPayload;
      return {
        segments: Array.isArray(obj.segments) ? obj.segments : null,
        outfitId: typeof obj.outfitId === "string" && obj.outfitId ? obj.outfitId : null,
        action: typeof obj.action === "string" && obj.action ? obj.action : null,
        se: resolveSe(obj.se),
      };
    }
    return { segments: null, outfitId: null, action: null, se: null };
  } catch {
    return { segments: null, outfitId: null, action: null, se: null };
  }
}
