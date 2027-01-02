// Unified client-side animation & outfit performance store.
//
// Wires the pure StageDirector state machine (./director-core.ts) to bundled
// outfit assets, localStorage cold-start caching, and server outfit persistence.
import { useSyncExternalStore } from "react";
import { api } from "../api";
import { DEFAULT_OUTFIT_ID, OUTFITS, type OutfitMeta } from "../../../server/src/wardrobe";
import { StageDirector, type DirectorPhase, type DirectorState } from "./director-core";
import { OUTFIT_ASSETS, type OutfitActionAsset, type OutfitMediaAssets } from "./outfits.generated";

export { OUTFITS, StageDirector };
export type { DirectorPhase, DirectorState, OutfitActionAsset, OutfitMediaAssets, OutfitMeta };

function browserStorage() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export const director = new StageDirector({
  hasOutfit: (outfitId) => Boolean(OUTFIT_ASSETS[outfitId]),
  hasAsset: (outfitId, actionName) => Boolean(OUTFIT_ASSETS[outfitId]?.actions[actionName]),
  firstActionFor: (outfitId) => {
    const assets = OUTFIT_ASSETS[outfitId];
    return assets ? Object.keys(assets.actions)[0] : undefined;
  },
  fallbackOutfitId: () => Object.keys(OUTFIT_ASSETS)[0] ?? "",
  persistOutfit: (outfitId) => {
    void api.setOutfit({ outfitId }).catch(() => {
      // Keep local switch responsive even if persistence momentarily fails.
    });
  },
  storage: browserStorage(),
});

export function useDirector(): DirectorState {
  return useSyncExternalStore(director.subscribe, director.get, director.get);
}

export function getOutfitAssets(outfitId: string): OutfitMediaAssets | null {
  return OUTFIT_ASSETS[outfitId] ?? OUTFIT_ASSETS[DEFAULT_OUTFIT_ID] ?? Object.values(OUTFIT_ASSETS)[0] ?? null;
}
