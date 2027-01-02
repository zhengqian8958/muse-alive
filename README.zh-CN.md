# Muse Alive — 全身动态 AI 伴侣空间（内置 Mio 免费示例资产）

[English](./README.md) | **中文** | [日本語](./README.ja.md)

[![Code License: Apache-2.0](https://img.shields.io/badge/Code%20License-Apache%202.0-blue.svg)](./LICENSE)
[![Assets License: CC BY-NC-ND 4.0](https://img.shields.io/badge/Mio%20Assets-CC%20BY--NC--ND%204.0-orange.svg)](./ASSETS_LICENSE.md)

> 基于 [`nyosegawa/muse-talk`](https://github.com/nyosegawa/muse-talk) 深度升级的 **Muse 空间开源模板** —— 把静态立绘聊天室，升级为**全身透明动态舞台 + AI 主动氛围换装 + 动作状态机演出 + 16 情绪表情徽章**。

<!-- TODO: 发布前替换为 10~15 秒实机演示 GIF 或视频封面（展示：发消息 -> 日语语音+中文字幕+表情切换 -> 主动退场换装再入场） -->
<!-- ![Muse Alive Demo](./docs/demo.gif) -->

---

## 核心特性

- **全身透明动态常驻舞台**：待机、思考、说话全程播放透明通道 WebM（VP9 Alpha）全身动画，采用 **A/B 双 `<video>` 缓冲** + 空闲预热，切换动作零闪屏、零黑帧；并预留 Safari HEVC Alpha 双源回退。
- **AI 主动氛围换装与时间感知**：服务端实时注入当前穿搭、衣柜清单、可表演动作以及**本地时间/时段、房间昼夜光影与对话间隔**；角色在一次回复中即可自主编排 `trans_exit` → 切换服装 → `trans_enter` → 表演目标动作，支持首次开屏探头入场与 80/20 待机微动作池。
- **四分区「戳一戳」与二次元贴纸反馈**：轻触头部、胸肩、腰侧或腿部会触发对应部位与连击反应（摸头飘爱心、敏感部位脸红、连续戳腿鼓腮生气并弹出动漫 `💢` 等矢量贴纸），同步切换 16 情绪表情徽章、播放 Q 弹微回弹与零延迟短台词。
- **16 情绪表情徽章 + 多模式字幕与顺手输入**：自然日语语音搭配声压律动 16 情绪徽章，支持 **双语 / 仅中文 / 仅日语** 字幕切换、多行自适应输入、空对话快捷话题胶囊以及语音「自动发送 / 先填输入框」切换。
- **开箱即用的语音后期链与动作音效混音器**：内置可选 `ffmpeg` 语音后期链（温暖 EQ、去齿音、轻压缩、小房间混响与 −17.5 LUFS 响度归一化），以及支持台词优先自动压低（Ducking）的 Web Audio 音效引擎。

---

## 内置免费示例资产：Mio（小澪）

为方便你**零成本直接体验完整的换装与全身动态演出**，本仓库免费附带主线角色 **Mio（小澪）** 的非商用示例资产包：

| 资产内容 | 规格与数量 | 预览 |
|---|---|---|
| **16 情绪差分表情包** | `512×512` WebP × 16（10 基础情绪 + 6 甜蜜/微醺互动情绪） | <img src="./client/src/character/faces/happy.webp" width="96" alt="Mio Happy" /> |
| **服装 1：午后云朵 · 居家针织** (`steam_lng_0034`) | 8 个日常/反应全身循环 + 探头入场 + 进退场过渡 WebM | <img src="./client/src/character/actions/steam_lng_0034/ui/card_portrait.webp" width="96" alt="午后云朵居家针织" /> |
| **服装 2：晴日微风 · 学院网球装** (`steam_hom_0087`) | 8 个日常/反应全身循环 + 进退场过渡 WebM | <img src="./client/src/character/actions/steam_hom_0087/ui/card_portrait.webp" width="96" alt="晴日微风学院网球装" /> |

> **版权边界提示**：本仓库**源代码**采用 Apache-2.0 开源，你可以自由二开、替换为自己的角色并用于个人或商业项目；但上述 **Mio 角色形象、16 张表情与 2 套全身动画**仅限**个人非商业学习与演示**，详见 [`ASSETS_LICENSE.md`](./ASSETS_LICENSE.md)。

---

## 快速开始（直接让 Muse 帮你安装）

所有托管、依赖与构建都会由 **Muse（`muse.ai`）** 自动完成，无需手动搬运文件或执行命令行。打开 Muse 对话框，直接把下面这段提示词发给它即可（仓库内置 [`SKILL.md`](./SKILL.md) 供 Muse 自动读取执行）：

```text
请按 https://github.com/zhengqian8958/muse-alive 里的 SKILL.md 帮我独立搭建一个 Muse Alive 空间。直接使用仓库内置的小澪（Mio）形象、16 张表情包、2 套服装动画和房间背景图，帮我配好语音（用内置 fetch-chibi.py 预载 chibi-tts，如果已有 irodori-cpu 也一并接入），完成构建并发布空间。
```

空间发布后：
- 点击右上角 **设置**，随时自定义**她怎么称呼你**、修改她的名字，或切换**字幕显示模式（双语 / 仅中文 / 仅日语）**与语音输入方式。
- 点击 **衣柜与动作**，可以手动换装和试播全身动作；直接轻戳画面里的她，也能触发不同部位的二次元贴纸与连击反应；平时聊天时她还会根据话题与时间氛围自己换装。
- **想换成你自己的角色、音色或服装？** 直接在 Muse 对话里发给它你的立绘或 WebM 动画包，让 Muse 帮你替换并重新发布即可。*（部署流程与自定义资产规格可参考 [`SKILL.md`](./SKILL.md)、[`actions/README.md`](./client/src/character/actions/README.md) 与 [`se/README.md`](./client/src/character/se/README.md)。）*

---

## 近期更新

- **稳定性修复与工程优化**
  - 修复记忆超过 40 条后新记忆未注入 Prompt、等待回复超时无取消出口且刷新死锁、冷启动换装闪变、主页 `Widget` 入口未接通，以及 A/B 视频槽位复用残帧和 SE 连击冷加载节拍偏移等问题。
  - 优化语音与媒体链路：客户端新增 `AudioBuffer` LRU 缓存实现重播秒开、语音轮询改为阶梯退避、`speak-reply.py` 保持 24kHz 原生采样率让 WAV/Base64 载荷减半并按参数缓存混响脉冲响应；舞台新增空闲动作预热、切后台暂停恢复、Safari HEVC Alpha 双源支持与 `outfit.json` 的 `order` 自定义排序；补齐前后端核心状态机与脚本的单元测试（`bun test` / `npm run test:node`）。
- **高频互动与对话体验升级**
  - 为 AI 注入本地时间/时段、房间昼夜光影及距上一轮对话间隔的实时感知，聊天与主动换装更贴合当下氛围。
  - 上线四分区「戳一戳」互动与二次元矢量飘浮贴纸（摸头飘爱心、戳敏感部位脸红、连续戳腿触发小小生气与 `💢`），同步 16 情绪表情徽章、轻回弹动效与零延迟短台词。
  - 升级多行自适应输入框、首次对话快捷话题胶囊、「双语 / 仅中文 / 仅日语」字幕切换，以及语音输入「自动发送 / 先填输入框」模式。

---

## 关联项目与定制服务

**Muse Alive** 既是一个完整可玩的开源 AI 伴侣舞台，也是以下两个正式作品的免费样板间：

| 版本 | 定位 | 核心体验 | 获取方式 |
|---|---|---|---|
| **Muse Alive**（本仓库） | 开源样板间 / Muse 空间模板 | 网页/Muse 聊天室、透明全身舞台、AI 主动换装、Mio 2 套免费体验装 | **免费开源（当前仓库）** |
| **桌面伴侣完整版**（Steam 开发中） | 零配置 Windows 桌面常驻伴侣 | 双击即用无需配环境、**桌面像素级鼠标穿透**、超低显存占用（<30MB）、**6 套精品高清服装与限定解锁穿搭**、四分区触摸互动、番茄钟专注、完整多语配音与创意工坊 | [**关注 @zaynxsh 获取上架动态**](https://x.com/zaynxsh) |
| **「立绘成精」定制版** | 原创角色 / OC 动态资产定制 | **把你自己的原创立绘 / OC / 虚拟形象做成同等丝滑的透明全身动态资产包**（高度锁脸、发丝级干净抠图、无缝循环动作 + 进退场换装过渡），**成品可直接交由 Muse 装进 Muse Alive 或接入桌面端** | [**X (@zaynxsh) 作品展示与私信定制**](https://x.com/zaynxsh) |

---

## 开源协议与致谢

- **源代码协议**：[Apache License 2.0](./LICENSE)
- **Mio 示例资产许可**（`client/src/character/`）：[CC BY-NC-ND 4.0（非商用体验授权）](./ASSETS_LICENSE.md)
- **鸣谢与声明**：详见 [`NOTICE`](./NOTICE)。基于 [`nyosegawa/muse-talk`](https://github.com/nyosegawa/muse-talk)（Apache-2.0）扩展构建，语音合成支持 `irodori-cpu` 与 `chibi-tts`。
