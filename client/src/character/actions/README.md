# 服装与全身动作资产目录

所有角色的全身动态服装包均放在本目录下，每套服装一个独立子目录：

```text
client/src/character/actions/
└── <outfit_id>/
    ├── outfit.json           # 服装元数据（名称、氛围描述、标签、defaultAction、moodMap，可选 order 排序权重）
    ├── actions.json          # 动作清单（name、file、可选 fileSafari、poster、loop、use）
    ├── anchor.webp           # 透明背景静态兜底立绘（与视频同画幅）
    ├── ui/
    │   ├── avatar_icon.webp  # 顶栏方形/圆形头像（推荐 256×256）
    │   └── card_portrait.webp# 衣柜卡片半身缩略图（推荐 360×480）
    └── animations/
        ├── idle_01_blink.webm    # 必填：主待机呼吸眨眼循环
        ├── idle_02_relaxed.webm  # 推荐：待机随机小动作（80/20 调度池）
        ├── idle_03_showcase.webm # 推荐：服装展示动作
        ├── idle_04_sleepy.webm   # 可选：犯困/打哈欠动作
        ├── react_happy.webm      # 互动反应动作
        ├── react_love.webm
        ├── react_shy.webm
        ├── react_surprised.webm
        ├── intro_peek_enter.webm # 可选：首次打开页面探头入场（非循环）
        ├── trans_enter.webm      # 换装入场过渡（非循环，不暴露给 Agent 单独调用）
        └── trans_exit.webm       # 换装退场过渡（非循环，不暴露给 Agent 单独调用）
```

> 默认内置的两套 **Mio（小澪）** 服装资产（`steam_lng_0034`、`steam_hom_0087`）遵循根目录 [`ASSETS_LICENSE.md`](../../../../ASSETS_LICENSE.md)（非商用示例授权）。

## 视频规格建议

- **封装与编码**：WebM（VP9 + Alpha 透明通道，如 `libvpx-vp9` + `yuva420p`）。如需兼容 iOS/macOS Safari 透明播放，可在同目录放置同名 HEVC Alpha `.mov`/`.mp4`（或在 `actions.json` 中填写 `fileSafari`），`sync-outfits.mjs` 会自动生成双 `<source>` 兼容映射
- **衣柜排序**：在 `outfit.json` 中添加数字字段 `"order": 0` 即可自定义展示顺序与默认首发服装（数值越小越靠前）
- **帧率与时长**：20–24 fps；待机/反应动作 2.5–3.5 秒无缝循环，进退场过渡 1.5–2.5 秒
- **分辨率与体积**：人物竖幅宽约 400–550 px，单文件控制在 300 KB – 1 MB 之间
- **一致性要求**：同一套服装内所有动作与 `anchor.webp` 保持统一画幅与脚底基准线，避免双缓冲切换时画面跳动

## 新增或替换服装包

1. 按上方目录结构放入 `client/src/character/actions/<your_outfit_id>/`。
2. 运行同步脚本刷新客户端静态导入表与服务端注册表：

```bash
bun scripts/sync-outfits.mjs
# 或使用 Node.js
node scripts/sync-outfits.mjs
```

3. 重新构建并发布空间即可在衣柜面板和 Agent 主动换装中生效。
