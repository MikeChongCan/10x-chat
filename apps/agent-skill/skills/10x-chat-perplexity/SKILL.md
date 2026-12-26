---
name: 10x-chat-perplexity
description: Use perplexity for chat, search, research in the user's Chrome. Load when the request names perplexity or the router selects it.
---

# perplexity

URL: https://www.perplexity.ai
Capabilities: chat, search, research.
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

Prefer the requested model for research. For best, prefer the newest Pro model, then Sonar Pro, then Sonar, then Auto. Research is a separate mode.

Open `js/open-models.ts`, then list `js/models.ts` and select with `js/pick-model.ts`.
Use the shared best-model skill for ranking and cache rules.

## Known quirks

Lexical drops line breaks on direct text insertion. Use `insert.ts` to paste plain text. It excludes the extra caret `<br>` after a trailing newline. Send only when `ok=true` and `len` matches the full prompt in UTF-16 units.

On the free plan the model button reads only "Model" and the top models are locked.

The sign-in popup can cover Submit. Check login and dialog state first. A visible composer can exist while signed out. For research, select Research from the composer mode menu before insertion. Read the last `.prose` block and include its source links.
