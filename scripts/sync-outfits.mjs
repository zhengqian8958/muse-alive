// Generate server/src/outfits.generated.ts and client/src/core/outfits.generated.ts
// from the outfit packs under client/src/character/actions/<outfit_id>/.
//
// Each outfit folder provides:
//   - outfit.json   (id, name, nameJa, description, scenePersona, tags, defaultAction, moodMap)
//   - actions.json  (array of { name, file, poster?, loop, use })
//   - anchor.webp, ui/avatar_icon.webp, ui/card_portrait.webp, animations/*.webm
//
// Run with either Bun or Node.js:
//   bun scripts/sync-outfits.mjs
//   node scripts/sync-outfits.mjs
import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const ACTIONS_DIR = join(root, "client/src/character/actions");
export const SERVER_GENERATED = join(root, "server/src/outfits.generated.ts");
export const CLIENT_GENERATED = join(root, "client/src/core/outfits.generated.ts");

const PREFERRED_ORDER = ["steam_lng_0034", "steam_hom_0087"];

function isEngineOnlyAction(name) {
  return name.startsWith("trans_") || name.startsWith("intro_");
}

function sortOutfitIds(ids) {
  return [...ids].sort((a, b) => {
    const ia = PREFERRED_ORDER.indexOf(a);
    const ib = PREFERRED_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
}

async function readJson(path) {
  const raw = await readFile(path, "utf8");
  return JSON.parse(raw);
}

export async function syncOutfits() {
  const entries = await readdir(ACTIONS_DIR, { withFileTypes: true });
  const candidateIds = sortOutfitIds(
    entries
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .filter((id) => existsSync(join(ACTIONS_DIR, id, "outfit.json"))),
  );

  const serverOutfits = [];
  const clientImports = [];
  const clientEntries = [];

  for (let idx = 0; idx < candidateIds.length; idx++) {
    const id = candidateIds[idx];
    const dir = join(ACTIONS_DIR, id);
    const meta = await readJson(join(dir, "outfit.json"));
    const rawActions = existsSync(join(dir, "actions.json"))
      ? await readJson(join(dir, "actions.json"))
      : [];

    const validActions = [];
    for (const act of rawActions) {
      if (!act?.name || !act?.file) continue;
      const absFile = join(dir, act.file);
      if (!existsSync(absFile)) {
        console.warn(`[sync-outfits] skipping missing clip: ${id}/${act.file}`);
        continue;
      }
      validActions.push({
        name: String(act.name),
        file: String(act.file).replaceAll("\\", "/"),
        loop: Boolean(act.loop),
        use: String(act.use ?? act.name),
      });
    }

    const playableActions = validActions
      .filter((a) => !isEngineOnlyAction(a.name))
      .map(({ name, loop, use }) => ({ name, loop, use }));
    const allActions = validActions.map(({ name, loop, use }) => ({ name, loop, use }));
    const actionNames = new Set(validActions.map((a) => a.name));

    serverOutfits.push({
      id: String(meta.id ?? id),
      name: String(meta.name ?? id),
      nameJa: String(meta.nameJa ?? meta.name ?? id),
      description: String(meta.description ?? ""),
      scenePersona: String(meta.scenePersona ?? meta.description ?? ""),
      tags: Array.isArray(meta.tags) ? meta.tags.map(String) : [],
      defaultAction: String(meta.defaultAction ?? playableActions[0]?.name ?? "idle_01_blink"),
      hasEnter: actionNames.has("trans_enter"),
      hasExit: actionNames.has("trans_exit"),
      moodMap: meta.moodMap && typeof meta.moodMap === "object" ? meta.moodMap : {},
      playableActions,
      allActions,
    });

    const prefix = `o${idx}`;
    const relBase = `../character/actions/${id}`;
    const hasAnchor = existsSync(join(dir, "anchor.webp"));
    const hasAvatar = existsSync(join(dir, "ui/avatar_icon.webp"));
    const hasCard = existsSync(join(dir, "ui/card_portrait.webp"));

    if (hasAnchor) clientImports.push(`import ${prefix}_anchor from "${relBase}/anchor.webp";`);
    if (hasAvatar) clientImports.push(`import ${prefix}_avatar from "${relBase}/ui/avatar_icon.webp";`);
    if (hasCard) clientImports.push(`import ${prefix}_card from "${relBase}/ui/card_portrait.webp";`);

    const clipLines = [];
    for (let aIdx = 0; aIdx < validActions.length; aIdx++) {
      const act = validActions[aIdx];
      const varName = `${prefix}_a${aIdx}`;
      clientImports.push(`import ${varName} from "${relBase}/${act.file}";`);
      clipLines.push(
        `      ${JSON.stringify(act.name)}: { file: ${varName}, loop: ${act.loop}, use: ${JSON.stringify(act.use)} },`,
      );
    }

    clientEntries.push(`  ${JSON.stringify(id)}: {
    id: ${JSON.stringify(id)},
    anchor: ${hasAnchor ? `${prefix}_anchor` : "null"},
    avatarIcon: ${hasAvatar ? `${prefix}_avatar` : "null"},
    cardPortrait: ${hasCard ? `${prefix}_card` : "null"},
    actions: {
${clipLines.join("\n")}
    },
  },`);
  }

  const defaultOutfitId = serverOutfits[0]?.id ?? "";

  const serverCode = `// AUTO-GENERATED by scripts/sync-outfits.mjs — DO NOT EDIT MANUALLY.
// Re-run \`bun scripts/sync-outfits.mjs\` (or \`node scripts/sync-outfits.mjs\`) after adding or editing outfits.

export type OutfitActionMeta = {
  readonly name: string;
  readonly loop: boolean;
  readonly use: string;
};

export type OutfitMeta = {
  readonly id: string;
  readonly name: string;
  readonly nameJa: string;
  readonly description: string;
  readonly scenePersona: string;
  readonly tags: readonly string[];
  readonly defaultAction: string;
  readonly hasEnter: boolean;
  readonly hasExit: boolean;
  readonly moodMap: Readonly<Record<string, readonly string[]>>;
  readonly playableActions: readonly OutfitActionMeta[];
  readonly allActions: readonly OutfitActionMeta[];
};

export const DEFAULT_OUTFIT_ID: string = ${JSON.stringify(defaultOutfitId)};

export const OUTFITS: readonly OutfitMeta[] = ${JSON.stringify(serverOutfits, null, 2)} as const;
`;

  const clientCode = `// AUTO-GENERATED by scripts/sync-outfits.mjs — DO NOT EDIT MANUALLY.
// Static ES imports ensure Bun / @hatch/space-sdk bundles every outfit asset.
${clientImports.join("\n")}

export type OutfitActionAsset = {
  readonly file: string;
  readonly loop: boolean;
  readonly use: string;
};

export type OutfitMediaAssets = {
  readonly id: string;
  readonly anchor: string | null;
  readonly avatarIcon: string | null;
  readonly cardPortrait: string | null;
  readonly actions: Readonly<Record<string, OutfitActionAsset>>;
};

export const OUTFIT_ASSETS: Readonly<Record<string, OutfitMediaAssets>> = {
${clientEntries.join("\n")}
};
`;

  await writeFile(SERVER_GENERATED, serverCode, "utf8");
  await writeFile(CLIENT_GENERATED, clientCode, "utf8");
  return serverOutfits.map((o) => o.id);
}

const isMain =
  Boolean(import.meta.main) ||
  (Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url));

if (isMain) {
  const ids = await syncOutfits();
  console.log(`sync-outfits: ${ids.length} outfit(s): ${ids.join(", ")}`);
}
