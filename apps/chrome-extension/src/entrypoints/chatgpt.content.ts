import { fillChatgptComposer } from "~/contents/lib/chatgpt-composer"
import type { ImagePayload } from "~/contents/lib/dom-helpers"
import { createResponseCapture } from "~/contents/lib/response-observer"

const RESPONSE_SELECTORS = [
  "[data-chatgpt-assistant-response]",
  "[data-markdown-text-style='assistant-message']",
  "[data-message-author-role='assistant']",
  "article[data-testid='conversation-turn'] div[data-testid='markdown']",
  "article[data-testid^='conversation-turn'] [data-message-author-role='assistant']",
  "div[data-testid='assistant-turn']",
  "div[data-message-author-role='assistant'] .markdown",
  "[data-testid^='conversation-turn-'] [data-message-author-role='assistant']",
  ".agent-turn [data-message-author-role='assistant']"
]

const { ensureObserver, setActiveSession } = createResponseCapture(
  "chatgpt",
  RESPONSE_SELECTORS
)

let activeFillId = 0

const fillChatgptInput = async (
  prompt: string,
  sessionId?: string,
  autoSend = true,
  images?: ImagePayload[]
) => {
  const runId = ++activeFillId
  setActiveSession(sessionId)

  await fillChatgptComposer(prompt, {
    autoSend,
    images,
    isCancelled: () => runId !== activeFillId
  })
}

export default defineContentScript({
  matches: ["https://chatgpt.com/*", "https://www.chatgpt.com/*"],
  runAt: "document_end",
  main() {
    ensureObserver()

    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === "SET_PROMPT" && typeof message.prompt === "string") {
        ensureObserver()
        fillChatgptInput(
          message.prompt,
          message.sessionId,
          message.autoSend !== false,
          message.images
        )
        sendResponse({ success: true })
        return true
      }
      return false
    })

    window.addEventListener("load", () => {
      ensureObserver()
    })
  }
})
