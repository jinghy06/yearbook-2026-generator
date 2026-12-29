# 故事视觉素材许可与来源清单（ASSET_LICENSES）

本文件记录固定 12 屏故事主视觉与纸纹背景的来源、作者、许可与修改方式，对应代码映射 `src/lib/storyVisuals.ts` 与本地目录 `public/story-visuals/`。

## 使用总则

- 所有默认视觉均为**示例素材**（映射中 `isExample: true`），**不是用户本人实拍照片**，界面与导出页应展示「示例」标记（`credit.label` 与 `layout.caption` 已包含）。
- 运行时全部使用本地 WebP（`/story-visuals/*.webp`），映射中不含任何 `http(s)` 图片地址。离线 HTML 导出应将本地 WebP 文件编码为 `data:image/webp;base64,...` 内联（映射中 `desktop.file` / `mobile.file` 为相对于 `public/` 或构建后 `dist/` 的路径）。
- 每屏均提供桌面（`desktop`）与移动（`mobile`）两种尺寸裁切；首屏 `cover` 标记为 `layout.priority: 'high'`，其余为 `'low'`。
- 所有 12 屏使用 12 张互不相同的底图（9 张授权照片 + 3 幅原创艺术图），没有重复占位图；不重复依赖外链服务。

## AI 生成尝试与回退说明

本批视觉尝试在本机 GPU（RTX 3060 Laptop 6GB，Python diffusers 0.35.2 / torch CUDA 可用）上使用 `stabilityai/sd-turbo` 生成原创扩散模型图，但实测：

- `huggingface.co` 直连超时（连接 15s 无响应）；
- 镜像 `hf-mirror.com` 单连接下载仅约 0.75 MB/s，且并发 Range 下载返回 HTTP 502；sd-turbo fp16 权重总量超过 2GB，在当前网络下下载耗时与失败风险不现实。

因此按任务预案放弃低质或不可控的 AI 扩散图，**回退到 Pillow + numpy 原创程序生成** 3 幅高完成度套色版画 / 织纹版画 / 水墨印章艺术图与 1 张可平铺纸纹背景。所有视觉 `isAiGenerated` 均为 `false`。未使用任何 Unsplash+ 或付费素材。

## 授权照片（9 张）

以下 9 张均来自 Pexels 免费图片（Pexels 页面标注 `Free Stock Photo`），非 Premium / 付费图。摄影师姓名与图片地址已逐张通过照片页核验。

- **许可名称**：Pexels License
- **许可全文**：https://www.pexels.com/license/
- **许可要点**：可免费用于个人与商业用途，可修改/裁切，**不强制要求署名**（本项目自愿保留摄影师署名）；不得将未修改原图原样转售，不得暗示摄影师为项目背书，不得将人物照片用于冒犯性语境。
- **本地修改方式**：下载 2400px 宽 JPEG 后按构图焦点裁切为桌面/移动画幅，导出为 WebP；原始未裁切 JPEG 不提交进仓库，下载与裁切可通过 `scripts/process-story-photos.py` 复现。

| 场景 key | 桌面 / 移动本地文件 | 摄影师（作者） | 作品标题 | 来源页（Pexels） | 原图 URL | 本地裁切参数（宽×高 / 焦点x,y / WebP质量） |
| --- | --- | --- | --- | --- | --- | --- |
| `cover` | `story-visuals/cover-journal-window-desktop.webp`<br>`story-visuals/cover-journal-window-mobile.webp` | Letícia Alvares | Open Journal on Wooden Table by a Window | https://www.pexels.com/photo/open-journal-on-wooden-table-by-a-window-37323039/ （重定向短链：https://pexels.com/photo/open-journal-on-wooden-table-by-a-window-37323039/ ） | https://images.pexels.com/photos/37323039/pexels-photo-37323039/free-photo-of-open-journal-on-wooden-table-by-a-window.jpeg | 桌面 1280×1600 (0.50,0.56) q80；移动 960×1200 (0.50,0.57) q80 |
| `ritual` | `story-visuals/ritual-coffee-pour-desktop.webp`<br>`story-visuals/ritual-coffee-pour-mobile.webp` | Rachel Claire | Coffee pouring in cup placed on messy table | https://www.pexels.com/photo/coffee-pouring-in-cup-placed-on-messy-table-4997826/ （https://pexels.com/photo/coffee-pouring-in-cup-placed-on-messy-table-4997826/ ） | https://images.pexels.com/photos/4997826/pexels-photo-4997826.jpeg | 桌面 1600×1067 (0.44,0.50) q80；移动 960×1200 (0.42,0.50) q80 |
| `night` | `story-visuals/night-desk-lamp-desktop.webp`<br>`story-visuals/night-desk-lamp-mobile.webp` | Olaseni Omoare | Moody Workspace with Laptop and Lamp | https://www.pexels.com/photo/moody-workspace-with-laptop-and-lamp-30231780/ （https://pexels.com/photo/moody-workspace-with-laptop-and-lamp-30231780/ ） | https://images.pexels.com/photos/30231780/pexels-photo-30231780/free-photo-of-moody-workspace-with-laptop-and-lamp.jpeg | 桌面 1200×1500 (0.42,0.68) q80；移动 960×1200 (0.42,0.68) q80 |
| `ordinary-day` | `story-visuals/ordinary-day-bicycle-desktop.webp`<br>`story-visuals/ordinary-day-bicycle-mobile.webp` | Emmanuel Codden | A Bicycle by the Wall in Town | https://www.pexels.com/photo/a-bicycle-by-the-wall-in-town-15352508/ （https://pexels.com/photo/a-bicycle-by-the-wall-in-town-15352508/ ） | https://images.pexels.com/photos/15352508/pexels-photo-15352508/free-photo-of-a-bicycle-by-the-wall-in-town.jpeg | 桌面 1600×1067 (0.42,0.52) q75；移动 960×1200 (0.30,0.56) q75 |
| `footprint` | `story-visuals/footprint-train-window-desktop.webp`<br>`story-visuals/footprint-train-window-mobile.webp` | Darya Grey_Owl | Table in Train | https://www.pexels.com/photo/table-in-train-18492252/ （https://pexels.com/photo/table-in-train-18492252/ ） | https://images.pexels.com/photos/18492252/pexels-photo-18492252/free-photo-of-table-in-train.jpeg | 桌面 1200×1500 (0.50,0.56) q80；移动 960×1200 (0.50,0.57) q80 |
| `objects` | `story-visuals/objects-cobbler-repair-desktop.webp`<br>`story-visuals/objects-cobbler-repair-mobile.webp` | Abdul basit | Traditional Cobbler Repairing Old Shoe in Workshop | https://www.pexels.com/photo/traditional-cobbler-repairing-old-shoe-in-workshop-29828535/ （https://pexels.com/photo/traditional-cobbler-repairing-old-shoe-in-workshop-29828535/ ） | https://images.pexels.com/photos/29828535/pexels-photo-29828535/free-photo-of-traditional-cobbler-repairing-old-shoe-in-workshop.jpeg | 桌面 1440×1440 (0.46,0.50) q76；移动 960×1200 (0.48,0.60) q80 |
| `rescue` | `story-visuals/rescue-kintsugi-gold-desktop.webp`<br>`story-visuals/rescue-kintsugi-gold-mobile.webp` | Eky Rima Nurya Ganda | Ceramic Object on Display（金缮瓶） | https://www.pexels.com/photo/ceramic-object-on-display-15050454/ （https://pexels.com/photo/ceramic-object-on-display-15050454/ ） | https://images.pexels.com/photos/15050454/pexels-photo-15050454/free-photo-of-ceramic-object-on-display.jpeg | 桌面 1200×1600 (0.52,0.50) q80；移动 960×1280 (0.52,0.50) q80 |
| `keep-release` | `story-visuals/keep-release-drawers-desktop.webp`<br>`story-visuals/keep-release-drawers-mobile.webp` | Monstera Production | Many identical wooden boxes with round handles | https://www.pexels.com/photo/many-identical-wooden-boxes-with-round-handles-7794456/ （https://pexels.com/photo/many-identical-wooden-boxes-with-round-handles-7794456/ ） | https://images.pexels.com/photos/7794456/pexels-photo-7794456.jpeg | 桌面 1600×1067 (0.50,0.50) q80；移动 960×1200 (0.48,0.50) q80 |
| `memory` | `story-visuals/memory-wax-seal-letter-desktop.webp`<br>`story-visuals/memory-wax-seal-letter-mobile.webp` | Nur Yilmaz | Old Envelope and a Letter on a Desk | https://www.pexels.com/photo/old-envelope-and-a-letter-on-a-desk-10834124/ （https://pexels.com/photo/old-envelope-and-a-letter-on-a-desk-10834124/ ） | https://images.pexels.com/photos/10834124/pexels-photo-10834124.jpeg | 桌面 1200×1500 (0.42,0.48) q75；移动 960×1200 (0.42,0.48) q75 |

## 原创程序生成素材（3 幅主视觉 + 1 张背景纹理）

- **作者**：Yearbook 原创生成
- **来源**：本项目脚本 `scripts/generate-story-art.py`（Python + Pillow + numpy，纯算法绘制，无外部图像模型或第三方素材输入）
- **许可**：CC0 1.0（作者声明放弃相关版权权利，可自由使用、修改、再分发，无需署名；许可说明见 https://creativecommons.org/publicdomain/zero/1.0/ ）
- **生成与检验**：生成后经实际查看审图并调整签名笔锋与瓶身构图；色彩统一取自项目纸面墨色体系（`#F4F0E6` 纸色、`#171916` 墨色、`#C83E2B` 朱红、`#1D4E45` 深绿），采用周期性傅里叶噪声纸纹、多尺度油墨斑驳与纤维质感模拟版画/宣纸效果。

| 场景 / 用途 | 桌面 / 移动本地文件 | 说明 | 随机种子 |
| --- | --- | --- | --- |
| `beginning` | `story-visuals/beginning-art-desktop.webp`<br>`story-visuals/beginning-art-mobile.webp` | 年初新芽套色丝网版画：朱红圆日、深绿刻痕叶脉新芽、粗粝黑土与套色偏移 | 桌面 202601 / 移动 202602 |
| `delegation` | `story-visuals/delegation-art-desktop.webp`<br>`story-visuals/delegation-art-mobile.webp` | Agent 委托织纹版画：朱红与深绿经纬织带上下穿插、散出流苏线头，象征一来一回的委托与反馈 | 桌面 202603 / 移动 202604 |
| `signature` | `story-visuals/signature-art-desktop.webp`<br>`story-visuals/signature-art-mobile.webp` | 署名水墨圆相与朱砂印章：干笔飞白圆相、签名弧线与白文几何印章（无伪造文字） | 桌面 202605 / 移动 202606 |
| 全局纸纹背景 | `story-visuals/paper-grain-texture.webp` | 1024×1024 可平铺暖色手工纸纹理（纸纹斑驳 + 纤维丝） | 202607 |

## 复现命令

```bash
# 原创艺术图与纸纹（无需联网）
python scripts/generate-story-art.py
# 授权照片下载与响应式 WebP 裁切（首次需要访问 images.pexels.com）
python scripts/process-story-photos.py
```
