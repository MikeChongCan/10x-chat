# 10x-chat

[![Chrome 应用商店](https://img.shields.io/badge/Chrome%20Web%20Store-10xWise%20Multi--AI%20Chat-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/10xwise-multi-ai-chat/jamoinmdfbdocjnggffobhmpogbolncp)

[English](README.md) | 简体中文

通过你已登录的 Chrome 浏览器会话直接使用网页版 AI 助手（ChatGPT、Gemini、Claude、Grok、Perplexity 等），无需 API Key。

## TL;DR

本仓库包含两个独立应用：

1. **Agent 技能**（[`apps/agent-skill`](apps/agent-skill/README-zh.md)）—— 基于 Markdown + 浏览器 JS 的技能集合，让编程代理直接复用你已登录的 Chrome 会话进行网页 AI 对话、深度研究、图片/视频生成以及多模型并行对比（通过 Chrome DevTools MCP 或可选的 10xWise 原生桥接驱动）。
2. **Chrome 扩展 —— 10xWise Multi-AI Chat**（[`apps/chrome-extension`](apps/chrome-extension) · **[前往 Chrome 应用商店安装](https://chromewebstore.google.com/detail/10xwise-multi-ai-chat/jamoinmdfbdocjnggffobhmpogbolncp)**）—— Manifest V3 浏览器扩展，一次输入提示词（支持附带图片）即可同时发送给 ChatGPT、Gemini、Claude、Grok 和 Perplexity 并排对比回答，支持网页与 AI 对话一键导出 Markdown，并可作为 Agent 技能的可选原生桥接。

| 应用 | 路径 | 说明 | 分发方式 |
|------|------|------|----------|
| Agent 技能 | [`apps/agent-skill`](apps/agent-skill/README-zh.md) | 在你的 Chrome 中使用网页 AI 聊天、研究、图片和视频的技能集合。 | 无 npm 发布 |
| Chrome 扩展 | [`apps/chrome-extension`](apps/chrome-extension) | 10xWise Multi-AI Chat，在浏览器中一条提示词同时发给多个 AI 助手。 | [Chrome 应用商店](https://chromewebstore.google.com/detail/10xwise-multi-ai-chat/jamoinmdfbdocjnggffobhmpogbolncp) |

Chrome 扩展原位于 [`MikeChongCan/10x-chat-browser`](https://github.com/MikeChongCan/10x-chat-browser)，其完整 Git 历史已合并保留在本仓库中。

## 快速开始

```bash
# Agent 技能：按 apps/agent-skill/README-zh.md 完成安装与配置

# 开发 Agent 技能
cd apps/agent-skill && bun install && bun run test

# 开发 Chrome 扩展
cd apps/chrome-extension && bun install && bun run dev
```

## 发布说明

仅 Chrome 扩展使用发布 tag。Agent 技能不发布；旧版 npm CLI `10x-chat@0.12.1` 已冻结。

| 应用 | Tag 格式 | 工作流 |
|------|----------|--------|
| Agent 技能 | 无 | 不发布 |
| Chrome 扩展 | `chrome-extension-v<version>` | `.github/workflows/chrome-extension-release.yml`（[Chrome 应用商店](https://chromewebstore.google.com/detail/10xwise-multi-ai-chat/jamoinmdfbdocjnggffobhmpogbolncp)） |

Tag 版本号必须与对应应用 `package.json` 中的 `version` 一致。旧的 `v0.x.y` tag 属于历史 Agent 技能版本。

## 许可证

MIT。详见各应用目录下的 `LICENSE`。
