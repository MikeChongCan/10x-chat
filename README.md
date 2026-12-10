# 10x-chat

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-10xWise%20Multi--AI%20Chat-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/10xwise-multi-ai-chat/jamoinmdfbdocjnggffobhmpogbolncp)

English | [简体中文](README-zh.md)

Use web AI assistants (ChatGPT, Gemini, Claude, Grok, Perplexity, and more) through your own logged-in Chrome sessions — no API keys.

## TL;DR

This repository contains two independent apps:

1. **Agent Skills** ([`apps/agent-skill`](apps/agent-skill)) — Markdown + browser JS skills that let coding agents drive your existing Chrome logins for web AI chat, deep research, image/video generation, and parallel multi-model comparisons (via Chrome DevTools MCP or the optional 10xWise native bridge).
2. **Chrome Extension — 10xWise Multi-AI Chat** ([`apps/chrome-extension`](apps/chrome-extension) · **[Install from Chrome Web Store](https://chromewebstore.google.com/detail/10xwise-multi-ai-chat/jamoinmdfbdocjnggffobhmpogbolncp)**) — Manifest V3 extension that dispatches one prompt (plus images) to ChatGPT, Gemini, Claude, Grok, and Perplexity simultaneously for side-by-side comparison, Markdown chat/page clipping, and optional agent-bridge control.

| App | Path | What | Distribution |
|-----|------|------|--------------|
| Agent skills | [`apps/agent-skill`](apps/agent-skill) | Agent skills (markdown + JS) for web AI chat, research, images, and video in your Chrome. | No npm release |
| Chrome extension | [`apps/chrome-extension`](apps/chrome-extension) | 10xWise Multi-AI Chat. Sends one prompt to many AI assistants in your browser. | [Chrome Web Store](https://chromewebstore.google.com/detail/10xwise-multi-ai-chat/jamoinmdfbdocjnggffobhmpogbolncp) |

The Chrome extension previously lived in [`MikeChongCan/10x-chat-browser`](https://github.com/MikeChongCan/10x-chat-browser); its full git history is in this repository.

## Quick start

```bash
# Agent skills: follow apps/agent-skill/README.md for setup

# Develop the agent skill
cd apps/agent-skill && bun install && bun run test

# Develop the Chrome extension
cd apps/chrome-extension && bun install && bun run dev
```

## Releases

Only the Chrome extension has a release tag. Agent skills have no release.
The old npm CLI `10x-chat@0.12.1` is frozen.

| App | Tag | Workflow |
|-----|-----|----------|
| Agent skills | None | No release |
| Chrome extension | `chrome-extension-v<version>` | `.github/workflows/chrome-extension-release.yml` ([Chrome Web Store](https://chromewebstore.google.com/detail/10xwise-multi-ai-chat/jamoinmdfbdocjnggffobhmpogbolncp)) |

The tag version must match `version` in that app's `package.json`. Old tags `v0.x.y` belong to the agent skill.

## License

MIT. See each app's `LICENSE`.
