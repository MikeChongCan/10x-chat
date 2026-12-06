---
name: 10x-chat-grok
description: Use grok for chat, images in the user's Chrome. Load when the request names grok or the router selects it.
---

# grok

URL: https://grok.com
Capabilities: chat, images.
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
10. Run `../10x-chat/bin/wait.sh` with the page ID and this folder.
    It runs `js/state.ts` and `js/read.ts`. Return the answer, links, and media URLs.
11. For a missing element or wrong result, use [debug provider](../10x-chat/references/debug-provider.md).

## Model ranking

Prefer the newest Heavy or Expert, then Thinking, Fast, Auto. Use current menu names.

Open `js/open-models.ts`, then list `js/models.ts` and select with `js/pick-model.ts`.
Use the shared best-model skill for ranking and cache rules.

## Known quirks

The landing page uses a textarea. Chats can use Tiptap. Since 2026-12, answers are `[data-testid="assistant-message"]` and the send button is `aria-label="Send"`; older pages use `.message-bubble` for both turns. After send, wait for an assistant message after the user message. The model picker is `aria-label="Model: Expert"`; Heavy needs SuperGrok Heavy. A user echo is not an answer. For image requests, choose the image mode in the UI first.
