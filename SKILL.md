---
name: muse-alive
description: Deploy and customize the Muse Alive full-body animated AI companion Space (with bundled Mio sample character, 16 expressions, 2 outfits, autonomous outfit switching, and voice synthesis) on top of nyosegawa/muse-talk.
---

# Muse Alive — Setup & Customization Guide for Muse

Use this guide when a user asks to install, deploy, or customize **Muse Alive** (`https://github.com/zhengqian8958/muse-alive`) as a Muse TypeScript Space.

## 1. Prerequisites & Upstream Assets (`nyosegawa/muse-talk`)

Muse Alive extends [`nyosegawa/muse-talk`](https://github.com/nyosegawa/muse-talk) (Apache-2.0) and intentionally reuses two parts from upstream `muse-talk` instead of duplicating them:

1. **Room background images (required for client build)**:
   - Copy all 6 room background `.webp` files from `muse-talk/template/client/src/skin/assets/` into `<space>/client/src/skin/assets/`:
     - `day-landscape.webp`, `day-portrait.webp`
     - `evening-landscape.webp`, `evening-portrait.webp`
     - `night-landscape.webp`, `night-portrait.webp`
   - If `~/muse-talk` is not already cloned in the VM, shallow-clone `https://github.com/nyosegawa/muse-talk` first.
2. **Voice runtime**:
   - **Primary (`irodori-cpu`)**: Reuse the user's existing `irodori-cpu` installation and `.voice.gguf` file (or guide the user to create/select one following `nyosegawa/muse-talk`'s voice setup).
   - **Fallback (`chibi-tts`)**: Ensure `chibi-runtime` (`^0.4.0`) is installed and run `muse-talk/scripts/fetch-chibi.py <space>` so `<space>/voice/chibi/` has local fallback models ready.

## 2. Installing into a Muse Space

1. Create (or select) a Muse TypeScript Space (recommended slug: `muse-alive`). Keep the Space's platform-managed scaffold files (`AGENTS.md`, `bunfig.toml`, `@hatch/space-sdk` dependency, and Drizzle database setup).
2. Copy this repository's `client/`, `server/`, `drizzle/`, `scripts/`, and `space.json` metadata into the Space directory, and merge dependencies from `package.json` (`chibi-runtime`, `@tanstack/react-query`, `drizzle-orm`, `react`, `react-dom`, `recharts`, `zod`).
3. Copy the 6 room background `.webp` files from `nyosegawa/muse-talk/template/client/src/skin/assets/` into `<space>/client/src/skin/assets/`.
4. Update `<space>/server/src/character.json`:
   - Set `install.spaceDir` to the Space's actual directory (e.g., `~/workspace/ts-spaces/muse-alive`).
   - Set `install.repoDir` to the local `muse-talk` clone path (e.g., `~/muse-talk`).
   - Set `voice.irodori.voiceFile` to the user's `.voice.gguf` path (if `irodori-cpu` is not configured, the Space automatically falls back to `chibi-tts` or subtitle-only mode without failing).
   - Leave `userName` empty (`""`) unless the user specifies how they want to be called (users can also change both names anytime in **Settings → 名字与称呼**).
5. **Optional localization**:
   - The bundled Mio preset defaults to spoken Japanese + Chinese UI/subtitles.
   - If the user requests English, Japanese, or another interface/subtitle language, localize the UI strings in `client/src/skin/` (`Skin.tsx`, `Stage.tsx`, `Composer.tsx`, `panels.tsx`, `scene.tsx`), `client/index.html`, `server/src/character.json`, and the subtitle language instruction in `server/src/talk.ts`.
6. Run `bun scripts/sync-outfits.mjs` (also invoked automatically during `client/build.mjs`), typecheck (`bun run typecheck`), build, and publish the Space using the Space builder workflow.

## 3. Customizing Character, Outfits & Sound Effects

- **Replace 16 expressions**: Overwrite the 16 `512×512` `.webp` files under `client/src/character/faces/` (`neutral`, `happy`, `laugh`, `shy`, `surprised`, `sad`, `angry`, `thinking`, `troubled`, `sleepy`, `seductive`, `teasing`, `flushed`, `kiss`, `bliss`, `finger_lips`).
- **Add or replace full-body outfits**: Place each outfit folder under `client/src/character/actions/<outfit_id>/` following [`client/src/character/actions/README.md`](./client/src/character/actions/README.md), then run `bun scripts/sync-outfits.mjs` and rebuild.
- **Add action/ambient sound effects (optional)**: Drop audio slices into `client/src/character/se/`, register filenames in `se-manifest.json` (see [`client/src/character/se/README.md`](./client/src/character/se/README.md)), and rebuild.

## 4. Asset Licensing Reminder

- Source code is licensed under **Apache-2.0** ([`LICENSE`](./LICENSE)).
- Bundled Mio sample assets under `client/src/character/` are licensed for **personal, non-commercial use only** ([`ASSETS_LICENSE.md`](./ASSETS_LICENSE.md)). Do not publish Mio's sample assets in commercial products without separate written authorization.
