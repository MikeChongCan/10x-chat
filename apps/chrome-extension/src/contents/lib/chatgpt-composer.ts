import {
  attachImagesToEditor,
  clearContentEditableText,
  clickSendWhenReady,
  dispatchInputEvents,
  editorMatchesText,
  isElementVisible,
  readEditorText,
  setContentEditableText,
  setNativeValue,
  waitForFirstMatchingElement,
  type ImagePayload
} from "./dom-helpers"
export const CHATGPT_SEND_BUTTON_SELECTORS = [
  "#composer-submit-button",
  "button[data-testid='send-button']",
  "button[type='submit']",
  "button[aria-label='Send']",
  "button[aria-label='Send prompt']",
  "button[aria-label='Send message']",
  "button[aria-label*='Send' i]",
  "button[aria-label*='发送' i]"
]

export const CHATGPT_EDITOR_SELECTORS = [
  "div.ProseMirror[contenteditable='true']",
  "div#prompt-textarea[contenteditable='true'].ProseMirror",
  "div#prompt-textarea[contenteditable='true']",
  "[contenteditable='true'].ProseMirror#prompt-textarea",
  "div[data-composer-markdown][contenteditable='true']",
  "div[role='textbox'][contenteditable='true']",
  "[data-composer-body] [contenteditable='true']",
  "form [contenteditable='true']",
  "form textarea",
  "textarea"
]

export type ChatgptComposerTiming = {
  editorWaitTimeoutMs?: number
  clearSyncTimeoutMs?: number
  clearPollIntervalMs?: number
  promptSettleMs?: number
  sendTimeoutMs?: number
  maxSyncAttempts?: number
}

const DEFAULT_EDITOR_WAIT_MS = 30_000
const DEFAULT_CLEAR_SYNC_TIMEOUT_MS = 2_000
const DEFAULT_CLEAR_POLL_INTERVAL_MS = 25
const DEFAULT_PROMPT_SETTLE_MS = 250
const DEFAULT_SEND_TIMEOUT_MS = 30_000
const DEFAULT_MAX_SYNC_ATTEMPTS = 3
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const getComposerContainer = (editor: HTMLElement): Document | Element =>
  (editor.closest("form") ??
    editor.closest("[data-composer-body]") ??
    editor.closest("[data-composer-surface]") ??
    editor.closest("[class*='composer']") ??
    document) as Document | Element

const writePromptToEditor = (editor: HTMLElement, prompt: string) => {
  if (editor instanceof HTMLTextAreaElement) {
    editor.focus()
    setNativeValue(editor, prompt)
    dispatchInputEvents(editor)
  } else {
    setContentEditableText(editor, prompt)
  }
}
const findChatgptSendButton = (
  root: Document | Element
): HTMLButtonElement | null => {
  for (const selector of CHATGPT_SEND_BUTTON_SELECTORS) {
    const matches = Array.from(root.querySelectorAll<HTMLButtonElement>(selector))
    const match = matches.find(
      (button) =>
        !button.disabled &&
        (button.getAttribute("aria-disabled") || "").toLowerCase() !== "true" &&
        isElementVisible(button)
    )
    if (match) {
      return match
    }
  }
  return null
}

const clearEditorAndWait = async (
  editor: HTMLElement,
  clearSyncTimeoutMs: number,
  clearPollIntervalMs: number,
  isCancelled: () => boolean
): Promise<boolean> => {
  const hasDomText = readEditorText(editor).length > 0
  const hasSendButton = Boolean(
    findChatgptSendButton(getComposerContainer(editor))
  )
  if (!hasDomText && !hasSendButton) {
    return true
  }

  if (hasDomText) {
    if (editor instanceof HTMLTextAreaElement) {
      editor.focus()
      setNativeValue(editor, "")
      dispatchInputEvents(editor)
    } else {
      clearContentEditableText(editor)
    }
  }

  const deadline = Date.now() + clearSyncTimeoutMs
  while (Date.now() < deadline) {
    if (isCancelled() || !isElementVisible(editor)) {
      return false
    }
    if (!findChatgptSendButton(getComposerContainer(editor))) {
      return true
    }
    await sleep(clearPollIntervalMs)
  }
  return (
    !isCancelled() &&
    isElementVisible(editor) &&
    !findChatgptSendButton(getComposerContainer(editor))
  )
}
export const fillChatgptComposer = async (
  prompt: string,
  options: {
    autoSend?: boolean
    images?: ImagePayload[]
    isCancelled?: () => boolean
    timing?: ChatgptComposerTiming
  } = {}
): Promise<boolean> => {
  const autoSend = options.autoSend !== false
  const images = options.images
  const isCancelled = options.isCancelled ?? (() => false)
  const editorWaitTimeoutMs =
    options.timing?.editorWaitTimeoutMs ?? DEFAULT_EDITOR_WAIT_MS
  const clearSyncTimeoutMs =
    options.timing?.clearSyncTimeoutMs ?? DEFAULT_CLEAR_SYNC_TIMEOUT_MS
  const clearPollIntervalMs =
    options.timing?.clearPollIntervalMs ?? DEFAULT_CLEAR_POLL_INTERVAL_MS
  const promptSettleMs =
    options.timing?.promptSettleMs ?? DEFAULT_PROMPT_SETTLE_MS
  const sendTimeoutMs =
    options.timing?.sendTimeoutMs ?? DEFAULT_SEND_TIMEOUT_MS
  const maxSyncAttempts =
    options.timing?.maxSyncAttempts ?? DEFAULT_MAX_SYNC_ATTEMPTS

  let editor = await waitForFirstMatchingElement<HTMLElement>(
    CHATGPT_EDITOR_SELECTORS,
    editorWaitTimeoutMs
  )
  if (!editor || isCancelled()) {
    return false
  }

  let shouldAutoSend = autoSend

  const cleared = await clearEditorAndWait(
    editor,
    clearSyncTimeoutMs,
    clearPollIntervalMs,
    isCancelled
  )
  if (isCancelled()) {
    return false
  }
  if (!cleared && shouldAutoSend) {
    console.warn(
      "10x Chat: ChatGPT did not confirm clearing the previous draft; skipping auto-send"
    )
    shouldAutoSend = false
  }

  if (images && images.length > 0) {
    const attached = await attachImagesToEditor(editor, images)
    if (!attached) {
      console.warn(
        `10x Chat: ChatGPT did not confirm ${images.length} image attachment(s); sending prompt anyway`
      )
    }
    if (isCancelled()) {
      return false
    }
  }

  if (!isElementVisible(editor)) {
    const fresh = await waitForFirstMatchingElement<HTMLElement>(
      CHATGPT_EDITOR_SELECTORS,
      Math.min(editorWaitTimeoutMs, 5_000)
    )
    if (!fresh || isCancelled()) {
      return false
    }
    editor = fresh
  }

  writePromptToEditor(editor, prompt)

  if (!shouldAutoSend) {
    return !autoSend
  }

  for (let attempt = 0; attempt < maxSyncAttempts; attempt += 1) {
    await sleep(promptSettleMs)
    if (isCancelled()) {
      return false
    }

    if (!isElementVisible(editor)) {
      const fresh = await waitForFirstMatchingElement<HTMLElement>(
        CHATGPT_EDITOR_SELECTORS,
        Math.min(editorWaitTimeoutMs, 5_000)
      )
      if (!fresh || isCancelled()) {
        return false
      }
      editor = fresh
    }

    if (editorMatchesText(editor, prompt)) {
      break
    }

    if (attempt < maxSyncAttempts - 1) {
      const retryCleared = await clearEditorAndWait(
        editor,
        clearSyncTimeoutMs,
        clearPollIntervalMs,
        isCancelled
      )
      if (isCancelled()) {
        return false
      }
      if (!retryCleared) {
        console.warn(
          "10x Chat: ChatGPT did not confirm clearing a restored draft; skipping auto-send"
        )
        if (isElementVisible(editor)) {
          writePromptToEditor(editor, prompt)
        }
        return false
      }
      writePromptToEditor(editor, prompt)
    }
  }

  if (!editorMatchesText(editor, prompt)) {
    console.warn(
      "10x Chat: ChatGPT editor text did not match prompt after retries; skipping auto-send"
    )
    return false
  }

  if (isCancelled()) {
    return false
  }

  return clickSendWhenReady(
    getComposerContainer(editor),
    editor,
    CHATGPT_SEND_BUTTON_SELECTORS,
    sendTimeoutMs,
    {
      shouldAbort: isCancelled,
      findButton: findChatgptSendButton,
      canSend: () =>
        !isCancelled() &&
        isElementVisible(editor) &&
        editorMatchesText(editor, prompt)
    }
  )
}
