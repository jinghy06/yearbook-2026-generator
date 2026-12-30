# 故事视觉素材许可与来源清单（ASSET_LICENSES）

本文件记录图片主导 12 屏故事默认视觉与纸纹素材的来源、作者、许可与生成/裁切方式，对应代码映射 `src/lib/storyVisuals.ts`、离线内联包 `src/lib/storyInlineVisuals.ts` 与本地目录 `public/story-visuals/`。

## 使用总则与界面标注

- 默认视觉共 **12 幅主视觉**（9 张 Pexels 授权照片 + 3 幅 Pillow 原创程序艺术图），对应固定 12 屏各一幅，互不重复；另有 **1 张纸纹素材**（`paper-grain-texture.webp`）单独登记在 `STORY_VISUAL_TEXTURES`，不计入 12 屏主视觉。未使用任何 Unsplash+、付费图库素材或外链图床。
- **全部默认视觉均为示例/意象素材，不是用户本人实拍照片，也不代表用户本人的真实经历**：映射中 `isExample: true`。界面与离线故事 HTML 的图注徽标统一按数据性质显示：
  - `isFictionalDemo: true`（虚构演示）：徽标为 **「示例配图」**，只有年初、日常仪式、物件、那晚 4 屏显示 `layout.caption` 说明文字，多数版式只显示来源徽标；
  - `isFictionalDemo: false`（空白真实年结 / 用户本人数据但未放本人照片）：徽标为 **「意象图」**，`layout.caption` 显示范围同上，同样只作情绪意象；
  - 某屏放入用户本人照片（`storyPhotos`）后：该屏主视觉替换默认配图，显示 **「本人照片」** 徽标（不再标「示例配图 / 意象图」）；图注 `caption` 只在 `self` 受众显示，`public` 受众不输出任何用户照片。
- **运行时（React 应用）**：从本地 `/story-visuals/*.webp` 加载（代码经 `resolveStoryAssetUrl` 处理 Vite `BASE_URL`，`public/story-visuals/` 在构建后原样复制到 `dist/story-visuals/`），通过 `<picture><source media="(max-width: 760px)">` 切换桌面/移动裁切；首屏 `cover` 为 `loading="eager"` / `fetchpriority="high"`，其余屏为 `lazy`。映射中所有 `src` / `file` 均为本地路径，不含 `http(s)` 图片地址，运行时不向外部图库发请求。
- **离线故事 HTML（`renderStoryHtml`）**：为了单文件断网可开并受 CSP `img-src data:` 约束，不直接读取 `dist/story-visuals/` 外链路径，而是把 `src/lib/storyInlineVisuals.ts` 里**预压缩的内联 WebP data URI**（`data:image/webp;base64,...`，含桌面/移动/缩略三档，由 `scripts/generate-story-inline-visuals.py` 生成）内联进 HTML；用户本人照片则以原有 `data:image/jpeg;base64,...` 或 `data:image/png;base64,...` 内联。离线 HTML 无 `<script>`、无外链资源。

## AI 生成尝试与回退说明（扩散模型未成功，仓库内无 AI 照片）

本批视觉曾尝试在本机 GPU（RTX 3060 Laptop 6GB，Python diffusers 0.35.2 / torch CUDA 可用）上使用扩散模型 `stabilityai/sd-turbo` 生成原创图，但模型权重下载未成功：

- `huggingface.co` 直连超时（连接 15s 无响应）；
- 镜像 `hf-mirror.com` 单连接下载仅约 0.75 MB/s，且并发 Range 下载返回 HTTP 502；sd-turbo fp16 权重总量超过 2GB，在当前网络下无法可靠下完。

因此按任务预案**放弃扩散模型路线，未产出任何扩散模型图片**。最终视觉只有两类：

1. **9 张真实授权摄影作品**：来自 Pexels 摄影师的实拍图库照片（Pexels License），不是本项目用 AI 生成的照片，也不是用户本人经历的照片。
2. **3 幅原创程序艺术图 + 1 张纸纹素材**：由 `scripts/generate-story-art.py` 用 **Pillow + numpy 纯算法绘制**（固定随机种子，无扩散模型、无神经网络推理、无第三方图像输入），按 CC0 1.0 发布。

所有 12 屏视觉映射的 `isAiGenerated` 均为 `false`。**本项目不声称拥有任何 AI 生成照片**；文案中的「AI / Agent」指年报统计的 AI Agent 工作记录或历史生成尝试，不代表素材是 AI 照片。

## 授权照片（9 张，Pexels License）

以下 9 张均来自 Pexels 免费图片（照片页标注 `Free Stock Photo`），非 Premium / 付费图。摄影师姓名与图片地址已逐张通过照片页核验。

- **许可名称**：Pexels License
- **许可全文**：https://www.pexels.com/license/
- **许可要点**：可免费用于个人与商业用途，可修改/裁切，**不强制要求署名**（本项目自愿在图注与本文档保留摄影师署名）；不得将未修改原图原样转售，不得暗示摄影师为项目背书，不得将人物照片用于冒犯性语境。
- **本地修改方式**：下载宽 2400px JPEG 后按构图焦点做 cover 裁切并导出 WebP；原始未裁切 JPEG 缓存在本地 `.asset-cache/originals/`（已被 `.gitignore` 的 `.asset-cache/` 规则忽略，不提交进仓库），下载与裁切可通过 `scripts/process-story-photos.py` 复现。
- 下表「来源页」同时给出标准页与 `sourceRef` 对应的 `pexels.com` 定位（`sourceRef` 即 `pexels.com/photo/...`）。

| 场景 key | 桌面 / 移动本地文件 | 摄影师（作者） | 作品标题 | 来源页（Pexels）与 sourceRef URL | 原图 URL | 本地裁切参数（宽×高 / 焦点x,y / WebP质量） |
| --- | --- | --- | --- | --- | --- | --- |
| `cover` | `story-visuals/cover-journal-window-desktop.webp`<br>`story-visuals/cover-journal-window-mobile.webp` | Letícia Alvares | Open Journal on Wooden Table by a Window | https://www.pexels.com/photo/open-journal-on-wooden-table-by-a-window-37323039/ （sourceRef URL：https://pexels.com/photo/open-journal-on-wooden-table-by-a-window-37323039/ ） | https://images.pexels.com/photos/37323039/pexels-photo-37323039/free-photo-of-open-journal-on-wooden-table-by-a-window.jpeg | 桌面 1280×1600 (0.50,0.56) q80；移动 960×1200 (0.50,0.57) q80 |
| `ritual` | `story-visuals/ritual-coffee-pour-desktop.webp`<br>`story-visuals/ritual-coffee-pour-mobile.webp` | Rachel Claire | Coffee pouring in cup placed on messy table | https://www.pexels.com/photo/coffee-pouring-in-cup-placed-on-messy-table-4997826/ （sourceRef URL：https://pexels.com/photo/coffee-pouring-in-cup-placed-on-messy-table-4997826/ ） | https://images.pexels.com/photos/4997826/pexels-photo-4997826.jpeg | 桌面 1600×1067 (0.44,0.50) q80；移动 960×1200 (0.42,0.50) q80 |
| `night` | `story-visuals/night-desk-lamp-desktop.webp`<br>`story-visuals/night-desk-lamp-mobile.webp` | Olaseni Omoare | Moody Workspace with Laptop and Lamp | https://www.pexels.com/photo/moody-workspace-with-laptop-and-lamp-30231780/ （sourceRef URL：https://pexels.com/photo/moody-workspace-with-laptop-and-lamp-30231780/ ） | https://images.pexels.com/photos/30231780/pexels-photo-30231780/free-photo-of-moody-workspace-with-laptop-and-lamp.jpeg | 桌面 1200×1500 (0.42,0.68) q80；移动 960×1200 (0.42,0.68) q80 |
| `ordinary-day` | `story-visuals/ordinary-day-bicycle-desktop.webp`<br>`story-visuals/ordinary-day-bicycle-mobile.webp` | Emmanuel Codden | A Bicycle by the Wall in Town | https://www.pexels.com/photo/a-bicycle-by-the-wall-in-town-15352508/ （sourceRef URL：https://pexels.com/photo/a-bicycle-by-the-wall-in-town-15352508/ ） | https://images.pexels.com/photos/15352508/pexels-photo-15352508/free-photo-of-a-bicycle-by-the-wall-in-town.jpeg | 桌面 1600×1067 (0.42,0.52) q75；移动 960×1200 (0.30,0.56) q75 |
| `footprint` | `story-visuals/footprint-train-window-desktop.webp`<br>`story-visuals/footprint-train-window-mobile.webp` | Darya Grey_Owl | Table in Train | https://www.pexels.com/photo/table-in-train-18492252/ （sourceRef URL：https://pexels.com/photo/table-in-train-18492252/ ） | https://images.pexels.com/photos/18492252/pexels-photo-18492252/free-photo-of-table-in-train.jpeg | 桌面 1200×1500 (0.50,0.56) q80；移动 960×1200 (0.50,0.57) q80 |
| `objects` | `story-visuals/objects-cobbler-repair-desktop.webp`<br>`story-visuals/objects-cobbler-repair-mobile.webp` | Abdul basit | Traditional Cobbler Repairing Old Shoe in Workshop | https://www.pexels.com/photo/traditional-cobbler-repairing-old-shoe-in-workshop-29828535/ （sourceRef URL：https://pexels.com/photo/traditional-cobbler-repairing-old-shoe-in-workshop-29828535/ ） | https://images.pexels.com/photos/29828535/pexels-photo-29828535/free-photo-of-traditional-cobbler-repairing-old-shoe-in-workshop.jpeg | 桌面 1440×1440 (0.46,0.50) q76；移动 960×1200 (0.48,0.60) q80 |
| `rescue` | `story-visuals/rescue-kintsugi-gold-desktop.webp`<br>`story-visuals/rescue-kintsugi-gold-mobile.webp` | Eky Rima Nurya Ganda | Ceramic Object on Display（金缮瓶） | https://www.pexels.com/photo/ceramic-object-on-display-15050454/ （sourceRef URL：https://pexels.com/photo/ceramic-object-on-display-15050454/ ） | https://images.pexels.com/photos/15050454/pexels-photo-15050454/free-photo-of-ceramic-object-on-display.jpeg | 桌面 1200×1600 (0.52,0.50) q80；移动 960×1280 (0.52,0.50) q80 |
| `keep-release` | `story-visuals/keep-release-drawers-desktop.webp`<br>`story-visuals/keep-release-drawers-mobile.webp` | Monstera Production | Many identical wooden boxes with round handles | https://www.pexels.com/photo/many-identical-wooden-boxes-with-round-handles-7794456/ （sourceRef URL：https://pexels.com/photo/many-identical-wooden-boxes-with-round-handles-7794456/ ） | https://images.pexels.com/photos/7794456/pexels-photo-7794456.jpeg | 桌面 1600×1067 (0.50,0.50) q80；移动 960×1200 (0.48,0.50) q80 |
| `memory` | `story-visuals/memory-wax-seal-letter-desktop.webp`<br>`story-visuals/memory-wax-seal-letter-mobile.webp` | Nur Yilmaz | Old Envelope and a Letter on a Desk | https://www.pexels.com/photo/old-envelope-and-a-letter-on-a-desk-10834124/ （sourceRef URL：https://pexels.com/photo/old-envelope-and-a-letter-on-a-desk-10834124/ ） | https://images.pexels.com/photos/10834124/pexels-photo-10834124.jpeg | 桌面 1200×1500 (0.42,0.48) q75；移动 960×1200 (0.42,0.48) q75 |

## 原创程序生成素材（3 幅主视觉 + 1 张纸纹素材）

- **作者**：Yearbook 原创生成（Pillow 程序绘制）
- **来源**：本项目脚本 `scripts/generate-story-art.py`（Python + Pillow + numpy，纯算法绘制，无外部图像模型或第三方素材输入）
- **许可**：CC0 1.0（作者声明放弃相关版权权利，可自由使用、修改、再分发，无需署名；许可说明见 https://creativecommons.org/publicdomain/zero/1.0/ ）
- **色彩与质感**：取自项目纸面墨色体系（`#F4F0E6` 纸色、`#171916` 墨色、`#C83E2B` 朱红、`#1D4E45` 深绿），用周期傅里叶噪声生成色调斑驳，并在表层叠加纤维短线模拟纸面/版画肌理。它是程序化肌理模拟，不承诺等同于真实手工宣纸或无缝无限平铺贴图。

| 场景 / 用途 | 桌面 / 移动本地文件 | 说明 | 随机种子 |
| --- | --- | --- | --- |
| `beginning` | `story-visuals/beginning-art-desktop.webp`<br>`story-visuals/beginning-art-mobile.webp` | 年初新芽套色丝网版画：朱红圆日、深绿刻痕叶脉新芽、粗粝黑土与套色偏移 | 桌面 202601 / 移动 202602 |
| `delegation` | `story-visuals/delegation-art-desktop.webp`<br>`story-visuals/delegation-art-mobile.webp` | Agent 委托织纹版画：朱红与深绿经纬织带上下穿插、散出流苏线头，象征一来一回的委托与反馈 | 桌面 202603 / 移动 202604 |
| `signature` | `story-visuals/signature-art-desktop.webp`<br>`story-visuals/signature-art-mobile.webp` | 署名水墨圆相与朱砂印章：干笔飞白圆相、签名弧线与白文几何印章（无伪造文字） | 桌面 202605 / 移动 202606 |
| 纸纹素材（`STORY_VISUAL_TEXTURES`） | `story-visuals/paper-grain-texture.webp` | 1024×1024 暖色手工纸质感纹理（周期色调斑驳 + 表层纤维丝）；**色调噪声层按周期可平铺，但手绘纤维线在图块边缘未做环绕拼接，二维平铺时接缝处可能有轻微纤维断差**；当前界面与离线故事 HTML 实际使用纯色纸底（`#F4F0E6` / `#FAF7F0`），未把该纹理铺成全局 CSS 背景 | 202607 |

## 复现与再生成说明

环境要求：Python `>= 3.10`，Pillow `>= 9.1`（脚本使用 `Image.Resampling.LANCZOS` 并保存 WebP，需 Pillow 自带 WebP 支持），`generate-story-art.py` 另需 `numpy`。本次素材与内联包在 **Python 3.10.6 / Pillow 12.0.0 / numpy 2.2.6** 下生成与验证。

```bash
# 1. 原创艺术图与纸纹（纯本地，无需联网）-> public/story-visuals/*.webp
python scripts/generate-story-art.py

# 2. 授权照片下载与响应式 WebP 裁切（首次需访问 images.pexels.com，之后命中 .asset-cache/originals 缓存）
#    原始 JPEG 只写入 .asset-cache/originals/（git 已忽略），不会提交
python scripts/process-story-photos.py

# 3. 若上面两步重新编码导致 WebP 字节变化，按脚本 stdout 打印的 JSON 清单
#    同步 src/lib/storyVisuals.ts 中对应 desktop/mobile 的 width、height、bytes 字段，
#    然后重新生成离线 HTML 用的内联压缩 WebP data URI 模块：
python scripts/generate-story-inline-visuals.py
```

再生成注意事项：

- `generate-story-inline-visuals.py` 固定以 UTF-8 + **LF** 换行写出 `src/lib/storyInlineVisuals.ts`（避免 Windows 默认 CRLF 造成全文件 diff）；其余两个脚本向终端 stdout 输出 JSON 时也强制使用 UTF-8 + LF。
- 随机种子固定，因此在同一 Pillow/numpy/libwebp 版本下画面构图可复现；但 **WebP 编码字节数会随 Pillow / libwebp 版本变化**（已验证 Pillow 12.0.0 下重跑内联脚本与仓库中的 `storyInlineVisuals.ts` 逐字节一致）。跨版本重跑后若字节数变了，务必同步 `storyVisuals.ts` 的 `bytes` 字段并重跑第 3 步，保持映射与离线内联包一致。
- `.asset-cache/`、`.cache/`、`.hf-cache/`、`.model-cache/`、`local-models/` 均已写入 `.gitignore`，用于本地素材下载缓存和本地模型权重缓存；请勿把这些目录里的原始大图或模型权重提交进 Git。

---

## 「留痕博物馆」12 屏主视觉与称号卡背景（`public/museum-art/`，2026-12 新增）

- 来源：本项目通过本地 Kimi `image_generation` 插件以原创文字提示词辅助生成的 3D 器物风插画，非网络抓取图片、非 Pexels 实拍照片、非任何真实文物/品牌器物的复制。
- 文件：12 张场景器物透明底插画（`cover`、`beginning`、`ritual`、`night`、`ordinary-day`、`footprint`、`objects`、`delegation`、`rescue`、`keep-release`、`memory`、`signature` 对应的 `.webp`）及称号卡地球金弧线背景 `badge-bg.webp`，统一由 `scripts/process-museum-art.py` 裁切输出为 960×960 WebP；原始生成 PNG 保留在 `art-src/`。
- 离线导出：`scripts/generate-museum-inline-arts.py` 将上述 WebP 内联为 `src/lib/museumInlineArts.ts` 中的 base64 data URI，供严格 CSP、零脚本、零外链的离线故事 HTML 使用。
- 定位与声明：与旧版 `story-visuals` 一致，这些插画属于「馆藏意象 / 意象图」，**不是用户本人实拍，也不代表用户本人的真实经历**；用户放入本人照片时才标注「本人照片」，并遵循 self / trusted / public 三级受众隔离（public 强制移除本人照片与城市名）。
