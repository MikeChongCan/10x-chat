---
name: 10x-chat-gemini
description: Use gemini for chat, images, research in the user's Chrome. Load when the request names gemini or the router selects it.
---

# gemini

URL: https://gemini.google.com/app
Capabilities: chat, images, research.
Paths are relative to this skill's folder; build absolute paths from it.
Set `PROVIDER` to this folder and `ROUTER` to its sibling `10x-chat` folder.

## Steps

1. Follow [chat](../10x-chat/references/chat.md) with this provider.
2. Open the URL with `../10x-chat/bin/open.sh`. Keep the returned page ID.
3. Run `../10x-chat/bin/js.sh` with the page ID and `js/state.ts`.
4. If `state.blocked` is set, load [wait-user](../10x-chat-wait-user/SKILL.md).
5. If `state.loggedIn=false`, load [login](../10x-chat-login/SKILL.md).
6. If `MODEL=best` or the name is unknown, load [best-model](../10x-chat-best-model/SKILL.md).
7. Apply the provider steps in Known quirks below. Check requested settings in a snapshot.
8. Run `js/insert.ts` with `{"text":"the full prompt"}`. Check `ok=true` and `len`.
9. Run `js/send.ts` once. Check `ok=true`. Keep the page open during generation.
   Then run `../10x-chat/bin/page.sh select` with the page ID. Gemini does not finish in a background tab.
10. Run `../10x-chat/bin/wait.sh` with the page ID and this folder.
    It runs `js/state.ts` and `js/read.ts`. Return the answer, links, and media URLs.
11. For a missing element or wrong result, use [debug provider](../10x-chat/references/debug-provider.md).

## Model ranking

Observed menu (2026-12): Auto, Everyday help (4 Hydrogen), Deeper analysis (4 Neon), Code & complex work (4 Carbon, Ultra upsell), plus a Thinking level submenu (Low, Medium, High). `models.ts` prints `label (model)`; `pick-model.ts` accepts the label or the model name. Older menus: 3.5 Flash-Lite, 3.8 Flash, 3.1 Pro, 4 Argon. Prefer Argon or Deep Think, then Pro, Thinking, Flash, Flash-Lite. Use the current menu as truth. Fast is a legacy alias for Flash-Lite. Thinking was a legacy alias for Flash; ask if this is unclear.

Open `js/open-models.ts`, then list `js/models.ts` and select with `js/pick-model.ts`.
Use the shared best-model skill for ranking and cache rules.

## Known quirks

Set thinking with snapshot clicks: open the mode picker, click "Thinking level", then "High". The picker label then reads "currently Neon High". The mode menu is in `[popover]`, not just `.cdk-overlay-container`. The picker label can be "Open mode picker, currently Argon". Match names without version numbers. The composer is a Lexical editor (`[data-test-id="prompt-input"]`, `role=textbox`, `aria-label="Ask Gemini"`), not Quill `.ql-editor`: it applies `execCommand('insertText')` asynchronously, so `insert.ts` is async and returns `ok=true` only after the text is in the editor and Send (`[data-test-id="send-button"]`) is enabled. Class names are hashed; use `data-test-id`/`data-testid`/aria. Each answer is a `section[data-test-id="model-response"]` (`data-turn-status` is `streaming` then `settled`); the body is its `[data-model-response-turn-id]` child, and `chat-thought-card` and the `role=toolbar` action bar are not part of the answer. `message-content` is only a fallback. Stop button: `[data-test-id="stop-button"]`. In a background tab the answer can stay in the generating state until the tab is selected; seen 2026-11-06 with Pro (ChatGPT finished in the background). Stop buttons and image/research progress mean generation is active. For images, wait for loading to finish. For research, use the tools menu, choose Deep Research, submit, then confirm Start research if shown.
