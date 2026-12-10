import { fillChatgptComposer } from "../../src/contents/lib/chatgpt-composer"

const FAST_TIMING = {
  editorWaitTimeoutMs: 500,
  clearSyncTimeoutMs: 200,
  clearPollIntervalMs: 10,
  promptSettleMs: 60,
  sendTimeoutMs: 500,
  maxSyncAttempts: 3
}

const createMockChatgptComposer = (initialDraft = "", syncDelayMs = 25) => {
  const form = document.createElement("form")
  const editor = document.createElement("div")
  editor.className = "ProseMirror"
  editor.setAttribute("contenteditable", "true")

  const sendButton = document.createElement("button")
  sendButton.type = "submit"
  sendButton.setAttribute("aria-label", "Send")

  form.appendChild(editor)

  let pmCommittedText = initialDraft
  const submittedPrompts: string[] = []

  const syncSendButton = () => {
    const hasText = pmCommittedText.trim().length > 0
    if (hasText && !sendButton.isConnected) {
      form.appendChild(sendButton)
    } else if (!hasText && sendButton.isConnected) {
      sendButton.remove()
    }
  }

  if (initialDraft) {
    const p = document.createElement("p")
    p.textContent = initialDraft
    editor.appendChild(p)
  } else {
    editor.innerHTML = "<p><br></p>"
  }
  syncSendButton()

  let pendingTimer: number | undefined
  const observer = new MutationObserver(() => {
    const domSnapshot = Array.from(editor.querySelectorAll("p"))
      .map((p) => p.textContent ?? "")
      .join("\n")
      .trim()
    window.clearTimeout(pendingTimer)
    pendingTimer = window.setTimeout(() => {
      pmCommittedText = domSnapshot
      syncSendButton()
    }, syncDelayMs)
  })
  observer.observe(editor, { childList: true, subtree: true, characterData: true })

  sendButton.addEventListener("click", () => {
    submittedPrompts.push(pmCommittedText)
  })

  return {
    form,
    editor,
    sendButton,
    submittedPrompts,
    cleanup: () => {
      observer.disconnect()
      window.clearTimeout(pendingTimer)
    }
  }
}

describe("fillChatgptComposer", () => {
  let originalExecCommand: typeof document.execCommand

  beforeEach(() => {
    document.body.innerHTML = ""
    originalExecCommand = document.execCommand
    document.execCommand = jest.fn().mockReturnValue(false)
  })

  afterEach(() => {
    document.execCommand = originalExecCommand
  })

  it("clears a restored previous draft and waits for ProseMirror sync so the new prompt is sent", async () => {
    const composer = createMockChatgptComposer("previous prompt", 25)
    document.body.appendChild(composer.form)

    try {
      const sent = await fillChatgptComposer("brand new prompt", {
        timing: FAST_TIMING
      })

      expect(sent).toBe(true)
      expect(composer.submittedPrompts).toEqual(["brand new prompt"])
    } finally {
      composer.cleanup()
    }
  })

  it("targets the visible composer when a hidden previous conversation precedes it", async () => {
    const hiddenWrap = document.createElement("div")
    hiddenWrap.style.display = "none"
    const hiddenComposer = createMockChatgptComposer("old hidden conversation draft", 10)
    hiddenWrap.appendChild(hiddenComposer.form)

    const activeComposer = createMockChatgptComposer("", 15)

    document.body.appendChild(hiddenWrap)
    document.body.appendChild(activeComposer.form)

    try {
      const sent = await fillChatgptComposer("prompt for active chat", {
        timing: FAST_TIMING
      })

      expect(sent).toBe(true)
      expect(hiddenComposer.submittedPrompts).toEqual([])
      expect(activeComposer.submittedPrompts).toEqual(["prompt for active chat"])
    } finally {
      hiddenComposer.cleanup()
      activeComposer.cleanup()
    }
  })

  it("recovers when late draft hydration overwrites the editor during settle", async () => {
    const composer = createMockChatgptComposer("", 15)
    document.body.appendChild(composer.form)

    let hydratedOnce = false
    const lateHydrationObserver = new MutationObserver(() => {
      if (!hydratedOnce && composer.editor.textContent?.includes("fresh prompt")) {
        hydratedOnce = true
        setTimeout(() => {
          composer.editor.innerHTML = "<p>late restored previous draft</p>"
        }, 15)
      }
    })
    lateHydrationObserver.observe(composer.editor, { childList: true, subtree: true })

    try {
      const sent = await fillChatgptComposer("fresh prompt", {
        timing: FAST_TIMING
      })

      expect(sent).toBe(true)
      expect(composer.submittedPrompts).toEqual(["fresh prompt"])
    } finally {
      lateHydrationObserver.disconnect()
      composer.cleanup()
    }
  })

  it("skips auto-send rather than submitting a stale draft when the editor stays mismatched", async () => {
    const form = document.createElement("form")
    const editor = document.createElement("div")
    editor.className = "ProseMirror"
    editor.setAttribute("contenteditable", "true")
    editor.innerHTML = "<p>stuck previous prompt</p>"

    const sendButton = document.createElement("button")
    sendButton.type = "submit"
    sendButton.setAttribute("aria-label", "Send")
    let clicked = false
    sendButton.addEventListener("click", () => {
      clicked = true
    })

    form.appendChild(editor)
    form.appendChild(sendButton)
    document.body.appendChild(form)

    const revertObserver = new MutationObserver(() => {
      if (editor.textContent !== "stuck previous prompt") {
        editor.innerHTML = "<p>stuck previous prompt</p>"
      }
    })
    revertObserver.observe(editor, { childList: true, subtree: true })

    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const sent = await fillChatgptComposer("wanted new prompt", {
        timing: {
          ...FAST_TIMING,
          clearSyncTimeoutMs: 40,
          promptSettleMs: 30,
          maxSyncAttempts: 2
        }
      })

      expect(sent).toBe(false)
      expect(clicked).toBe(false)
    } finally {
      revertObserver.disconnect()
      warnSpy.mockRestore()
    }
  })

  it("aborts cleanly when superseded by a newer prompt submission", async () => {
    const composer = createMockChatgptComposer("previous prompt", 20)
    document.body.appendChild(composer.form)

    let cancelled = false
    setTimeout(() => {
      cancelled = true
    }, 25)

    try {
      const sent = await fillChatgptComposer("superseded prompt", {
        isCancelled: () => cancelled,
        timing: FAST_TIMING
      })

      expect(sent).toBe(false)
      expect(composer.submittedPrompts).toEqual([])
    } finally {
      composer.cleanup()
    }
  })

  it("fills the requested prompt but skips auto-send when clearing a previous draft times out", async () => {
    const composer = createMockChatgptComposer("slow previous prompt", 120)
    document.body.appendChild(composer.form)

    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const sent = await fillChatgptComposer("new prompt", {
        timing: {
          ...FAST_TIMING,
          clearSyncTimeoutMs: 40,
          promptSettleMs: 30
        }
      })

      expect(sent).toBe(false)
      expect(composer.submittedPrompts).toEqual([])
      expect(composer.editor.textContent).toBe("new prompt")
    } finally {
      composer.cleanup()
      warnSpy.mockRestore()
    }
  })

  it("waits for Send to clear even when a superseded run already emptied the DOM", async () => {
    const form = document.createElement("form")
    const editor = document.createElement("div")
    editor.className = "ProseMirror"
    editor.setAttribute("contenteditable", "true")
    editor.innerHTML = "<p><br></p>"

    const sendButton = document.createElement("button")
    sendButton.type = "submit"
    sendButton.setAttribute("aria-label", "Send")
    let clicked = false
    sendButton.addEventListener("click", () => {
      clicked = true
    })

    form.appendChild(editor)
    form.appendChild(sendButton)
    document.body.appendChild(form)

    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const sent = await fillChatgptComposer("superseding prompt", {
        timing: {
          ...FAST_TIMING,
          clearSyncTimeoutMs: 40,
          promptSettleMs: 30
        }
      })

      expect(sent).toBe(false)
      expect(clicked).toBe(false)
      expect(editor.textContent).toBe("superseding prompt")
    } finally {
      warnSpy.mockRestore()
    }
  })

  it("skips auto-send after a retry clear timeout even when an image attachment keeps Send enabled", async () => {
    const form = document.createElement("form")
    const editor = document.createElement("div")
    editor.className = "ProseMirror"
    editor.setAttribute("contenteditable", "true")
    editor.innerHTML = "<p><br></p>"
    form.appendChild(editor)
    document.body.appendChild(form)

    const sendButton = document.createElement("button")
    sendButton.type = "submit"
    sendButton.setAttribute("aria-label", "Send")
    let clicked = false
    sendButton.addEventListener("click", () => {
      clicked = true
    })

    editor.addEventListener("paste", (event) => {
      event.preventDefault()
      const chip = document.createElement("div")
      chip.setAttribute("data-testid", "attachment-preview")
      form.appendChild(chip)
      form.appendChild(sendButton)
    })

    let hydrated = false
    const hydrationObserver = new MutationObserver(() => {
      if (!hydrated && editor.textContent?.includes("prompt with image")) {
        hydrated = true
        window.setTimeout(() => {
          editor.innerHTML = "<p>restored stale draft</p>"
        }, 10)
      }
    })
    hydrationObserver.observe(editor, { childList: true, subtree: true })

    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const sent = await fillChatgptComposer("prompt with image", {
        images: [
          {
            name: "pixel.png",
            type: "image/png",
            dataUrl:
              "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
          }
        ],
        timing: {
          ...FAST_TIMING,
          clearSyncTimeoutMs: 40,
          promptSettleMs: 30,
          maxSyncAttempts: 2
        }
      })

      expect(sent).toBe(false)
      expect(clicked).toBe(false)
      expect(editor.textContent).toBe("prompt with image")
    } finally {
      hydrationObserver.disconnect()
      warnSpy.mockRestore()
    }
  })

  it("ignores unrelated Search buttons inside the composer form during clear and send", async () => {
    const composer = createMockChatgptComposer("", 15)
    const searchButton = document.createElement("button")
    searchButton.type = "button"
    searchButton.setAttribute("aria-label", "Search the web")
    let searchClicked = false
    searchButton.addEventListener("click", () => {
      searchClicked = true
    })
    composer.form.insertBefore(searchButton, composer.editor)
    document.body.appendChild(composer.form)

    try {
      const sent = await fillChatgptComposer("prompt with search tool present", {
        timing: FAST_TIMING
      })

      expect(sent).toBe(true)
      expect(searchClicked).toBe(false)
      expect(composer.submittedPrompts).toEqual(["prompt with search tool present"])
    } finally {
      composer.cleanup()
    }
  })

  it("does not click Send if superseded or mutated while polling for the Send button", async () => {
    const form = document.createElement("form")
    const editor = document.createElement("div")
    editor.className = "ProseMirror"
    editor.setAttribute("contenteditable", "true")
    editor.innerHTML = "<p><br></p>"
    form.appendChild(editor)
    document.body.appendChild(form)

    let clicked = false
    const sendButton = document.createElement("button")
    sendButton.type = "submit"
    sendButton.setAttribute("aria-label", "Send")
    sendButton.addEventListener("click", () => {
      clicked = true
    })

    let cancelled = false
    const pending = fillChatgptComposer("first prompt", {
      isCancelled: () => cancelled,
      timing: {
        ...FAST_TIMING,
        promptSettleMs: 30,
        sendTimeoutMs: 400
      }
    })

    window.setTimeout(() => {
      cancelled = true
      editor.innerHTML = "<p>newer manual draft</p>"
      form.appendChild(sendButton)
    }, 80)

    const sent = await pending
    expect(sent).toBe(false)
    expect(clicked).toBe(false)
  })
})
