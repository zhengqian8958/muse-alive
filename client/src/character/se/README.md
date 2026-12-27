# 动作与环境音效素材（SE）

这里存放动作与生活氛围音效的录音切片。混音引擎位于 `client/src/core/se.ts`，cue 清单定义在同目录的 `se-manifest.json`。

仓库默认**不包含任何音频切片**：所有 cue 的 `files` 默认为空，触发时会自动静默降级，不会报错，也不会影响正常语音回复。

## 设计原则

- **自然录音优先**：推荐使用干净的拟音（Foley）或柔和提示音切片，避免刺耳或明显出戏的合成噪声。
- **随机变体防机械感**：引擎内置洗牌袋（Shuffle Bag）随机抽样、间隔/音量/语速微扰、连续触发衰减与冷却机制；为每个 layer 准备 **3–5 个不同切片** 即可获得自然不复读的听感。
- **台词永远优先**：角色开口说话时，音效总线会自动压低（Ducking），说完后平滑恢复。
- **克制触发**：只在对话语境明确对应某个动作或生活氛围时使用，不每句堆叠。

## 素材规格建议

- **格式**：`wav` / `mp3` / `ogg` / `m4a` / `aac` / `flac`（浏览器支持解码即可），建议 44.1 kHz 或 48 kHz。
- **响度与裁切**：统一至约 −16 LUFS（True Peak ≤ −1 dB），头尾静音裁干净，单次动作切片 0.3–2.5 秒为宜。
- **命名建议**：`<cue>_<role>_<序号>.<ext>`，例如 `cloth_fabric_01.ogg`、`tea_cup_02.wav`、`clap_clap_01.mp3`。

## 如何添加自定义音效

1. 将音频切片文件放入 `client/src/character/se/` 目录。
2. 在 `se-manifest.json` 对应 cue 的 layer `files` 数组中登记文件名。
3. 重新构建空间（`client/build.mjs` 会自动调用 `scripts/gen-se-assets.mjs` 刷新 `client/src/core/se-assets.generated.ts`，也可手动运行 `bun scripts/gen-se-assets.mjs` 或 `node scripts/gen-se-assets.mjs`）。
4. 打开界面 → 设置 → **「音量与音效」** 即可逐个 cue 试听并独立调节语音/音效音量。

如需新增清单之外的全新 cue：在 `se-manifest.json` 添加定义的同时，在 `server/src/se.ts` 的 `SE_CUES` 白名单中同步添加一行即可。
