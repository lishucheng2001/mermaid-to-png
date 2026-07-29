---
name: mermaid-to-png
description: 将 Markdown 中的 Mermaid 流程图直接转为超清 PNG 文件，默认 5×2K（12800px 宽）确保 PPT 中显示清晰。支持自定义分辨率倍率。依赖全局安装一次后复用。
---

# Mermaid → PNG 转换

> **目标**：将 Mermaid 流程图转为高分辨率 PNG，**直接在 PPT 中插入即可清晰显示**，无需缩放模糊。
>
> 默认输出 **5×2K（12800px 宽）**，即使在大屏投影或 4K 显示器上也足够锐利。

## 依赖安装（仅首次）

```bash
npm install -g @mermaid-js/mermaid-cli
```

这会同时安装 **mmdc**（mermaid 渲染引擎）和 **Puppeteer + Chromium**（约 300MB）。首次安装后，所有项目都能复用，无需反复下载。

## 用法

```bash
# 默认 5×2K（12800px 宽）— 适合 PPT
node ~/.claude/skills/mermaid-to-png/mermaid2png.js input.mmd -o output.png

# 指定倍率：2K（2560px 宽）
node ~/.claude/skills/mermaid-to-png/mermaid2png.js input.mmd -o output.png -m 1

# 指定倍率：5×2K（12800px 宽）
node ~/.claude/skills/mermaid-to-png/mermaid2png.js input.mmd -o output.png -m 5

# 直接指定像素宽度
node ~/.claude/skills/mermaid-to-png/mermaid2png.js input.mmd -o output.png -w 5120
```

缺省 `-o` 时，输出文件为输入文件名替换后缀 `.png`；缺省 `-m` 时为 **5**（12800px 宽）。

## 参数说明

| 参数 | 简写 | 说明 |
|------|------|------|
| `input.mmd` | — | 输入 mermaid 源码文件（必需） |
| `--output` | `-o` | 输出 PNG 路径（可选，缺省为输入文件名+.png） |
| `--multiplier` | `-m` | 分辨率倍率，基准 2560px，缺省 **5**（12800px 宽） |
| `--width` | `-w` | 直接指定输出宽度 px，覆盖 multiplier（可选） |

## 分辨率参考

| 倍率 | 宽度 | 适用场景 |
|------|------|---------|
| `-m 1` | 2560px | 2K，普通网页使用 |
| `-m 2` | 5120px | 4×2K，中等精度 |
| **`-m 5`（默认）** | **12800px** | **PPT 插入清晰显示，推荐** |
| `-m 8` | 20480px | 超大幅面印刷 |
| `-m 10` | 25600px | 极限精度，注意磁盘空间 |

## 完整流程

```bash
# 1. 从 Markdown 提取 mermaid 代码，保存为 .mmd 文件

# 2. 一行命令转为 PNG（默认 5×2K，PPT 清晰）
node ~/.claude/skills/mermaid-to-png/mermaid2png.js 图.mmd -o 图.png

# 3. 直接将 .png 插入 PPT
```

## 为什么默认 5×2K？

- 普通 PPT 幻灯片宽度约 25-33cm，**2560px 插入后会因拉伸变模糊**
- **12800px** 在 PPT 中缩放至 20-25% 即可全屏，**保留全部细节**
- 即使投影到 4K 大屏，文字依然锐利

## 原理

```
.mmd → mmdc → .svg (去 max-width 约束)
                         ↓
                   Puppeteer 渲染 → .png (指定分辨率)
```

1. `mmdc` 将 mermaid 源码渲染为 SVG
2. 脚本移除 SVG 的 `max-width` CSS 约束，使它可以自由缩放
3. Puppeteer（Chromium）加载 SVG 并截图为指定分辨率的 PNG

## 注意事项

- SVG 中的中文需要系统字体支持，Windows 系统自带中文字体，无需额外配置
- 超大分辨率（如 `-m 10`）会生成大文件，注意磁盘空间
- 临时文件自动清理，存放在系统临时目录

## 发布与分享

本技能文件夹独立完整，直接拷贝 `~/.claude/skills/mermaid-to-png/` 到其他人的相同路径即可使用（对方需先安装依赖）。
