import {
  waitForElement,
  waitForFirstMatchingElement,
  setNativeValue,
  dispatchInputEvents,
  clearContentEditableText,
  setContentEditableText,
  editorMatchesText,
  findSendButton,
  clickSendWhenReady
} from "../../src/contents/lib/dom-helpers"

describe("dom-helpers", () => {
  beforeEach(() => {
    document.body.innerHTML = ""
  })

  describe("waitForElement", () => {
    it("immediately returns element if already in DOM", async () => {
      const div = document.createElement("div")
      div.id = "target"
      document.body.appendChild(div)

      const found = await waitForElement("#target", 500)
      expect(found).toBe(div)
    })

    it("detects dynamically inserted element via MutationObserver", async () => {
      const promise = waitForElement("#async-target", 1000)

      setTimeout(() => {
        const div = document.createElement("div")
        div.id = "async-target"
        document.body.appendChild(div)
      }, 50)

      const found = await promise
      expect(found).not.toBeNull()
      expect(found?.id).toBe("async-target")
    })

    it("returns null if element is not found within timeout", async () => {
      const found = await waitForElement("#non-existent", 50)
      expect(found).toBeNull()
    })
  })

  describe("waitForFirstMatchingElement", () => {
    it("skips hidden ancestors and selects the visible matching editor", async () => {
      const hiddenWrapper = document.createElement("div")
      hiddenWrapper.style.display = "none"
      const hiddenEditor = document.createElement("div")
      hiddenEditor.className = "ProseMirror"
      hiddenEditor.setAttribute("contenteditable", "true")
      hiddenWrapper.appendChild(hiddenEditor)

      const visibleWrapper = document.createElement("div")
      const visibleEditor = document.createElement("div")
      visibleEditor.className = "ProseMirror"
      visibleEditor.setAttribute("contenteditable", "true")
      visibleWrapper.appendChild(visibleEditor)

      document.body.appendChild(hiddenWrapper)
      document.body.appendChild(visibleWrapper)

      const found = await waitForFirstMatchingElement<HTMLElement>(
        ["div.ProseMirror[contenteditable='true']"],
        500
      )
      expect(found).toBe(visibleEditor)
    })

    it("resolves when a hidden element later becomes visible", async () => {
      const wrapper = document.createElement("div")
      wrapper.style.display = "none"
      const editor = document.createElement("div")
      editor.className = "ProseMirror"
      editor.setAttribute("contenteditable", "true")
      wrapper.appendChild(editor)
      document.body.appendChild(wrapper)

      const promise = waitForFirstMatchingElement<HTMLElement>(
        ["div.ProseMirror[contenteditable='true']"],
        1000
      )

      setTimeout(() => {
        wrapper.style.display = ""
      }, 30)

      const found = await promise
      expect(found).toBe(editor)
    })
  })

  describe("setNativeValue and dispatchInputEvents for textarea", () => {
    it("sets value on HTMLTextAreaElement and dispatches input/change events", () => {
      const textarea = document.createElement("textarea")
      document.body.appendChild(textarea)

      let inputDispatched = false
      let changeDispatched = false
      textarea.addEventListener("input", () => { inputDispatched = true })
      textarea.addEventListener("change", () => { changeDispatched = true })

      setNativeValue(textarea, "Hello World from Test")
      dispatchInputEvents(textarea)

      expect(textarea.value).toBe("Hello World from Test")
      expect(inputDispatched).toBe(true)
      expect(changeDispatched).toBe(true)
    })
  })

  describe("setContentEditableText for rich text editors (ProseMirror / TipTap / Lexical)", () => {
    it("sets textContent and dispatches InputEvent on contenteditable div", () => {
      const editor = document.createElement("div")
      editor.setAttribute("contenteditable", "true")
      document.body.appendChild(editor)

      let inputEventReceived: InputEvent | null = null
      editor.addEventListener("input", (e) => {
        inputEventReceived = e as InputEvent
      })

      setContentEditableText(editor, "Testing Prompt Injection")

      expect(editor.textContent).toBe("Testing Prompt Injection")
      expect(inputEventReceived).not.toBeNull()
    })

    it("falls back when execCommand returns true without replacing existing text", () => {
      const editor = document.createElement("div")
      editor.className = "ProseMirror"
      editor.setAttribute("contenteditable", "true")
      editor.innerHTML = "<p>previous prompt</p>"
      document.body.appendChild(editor)

      const originalExecCommand = document.execCommand
      document.execCommand = jest.fn().mockReturnValue(true)
      try {
        setContentEditableText(editor, "new prompt")
      } finally {
        document.execCommand = originalExecCommand
      }

      expect(editorMatchesText(editor, "new prompt")).toBe(true)
      expect(editor.textContent).toBe("new prompt")
    })

    it("splits multiline prompts into ProseMirror paragraphs and clears cleanly", () => {
      const editor = document.createElement("div")
      editor.className = "ProseMirror"
      editor.setAttribute("contenteditable", "true")
      document.body.appendChild(editor)

      const originalExecCommand = document.execCommand
      document.execCommand = jest.fn().mockReturnValue(false)
      try {
        setContentEditableText(editor, "line one\nline two")
        expect(editor.querySelectorAll("p")).toHaveLength(2)
        expect(editorMatchesText(editor, "line one\nline two")).toBe(true)

        clearContentEditableText(editor)
        expect(editor.textContent?.trim()).toBe("")
      } finally {
        document.execCommand = originalExecCommand
      }
    })

    it("reads inline hard line breaks as newlines while ignoring trailing placeholder breaks", () => {
      const editor = document.createElement("div")
      editor.className = "ProseMirror"
      editor.setAttribute("contenteditable", "true")
      editor.innerHTML =
        "<p>first<br>second<br class='ProseMirror-trailingBreak'></p><p><br></p><p>third</p>"
      document.body.appendChild(editor)

      expect(editorMatchesText(editor, "first\nsecond\n\nthird")).toBe(true)
    })

    it("rejects prompts whose line breaks, indentation, or boundary whitespace differ", () => {
      const editor = document.createElement("div")
      editor.className = "ProseMirror"
      editor.setAttribute("contenteditable", "true")
      editor.innerHTML = "<p>if ok: run()</p>"
      document.body.appendChild(editor)

      expect(editorMatchesText(editor, "if ok:\n    run()")).toBe(false)

      editor.innerHTML = "<p>run()</p>"
      expect(editorMatchesText(editor, "    run()")).toBe(false)
      expect(editorMatchesText(editor, "run()\n")).toBe(false)

      editor.innerHTML = "<p>\u00a0\u00a0\u00a0\u00a0run()</p>"
      expect(editorMatchesText(editor, "    run()")).toBe(true)

      editor.innerHTML = "<p>first</p><p>second</p><p><br></p>"
      expect(editorMatchesText(editor, "first\nsecond\n")).toBe(true)
    })
  })

  describe("findSendButton and clickSendWhenReady", () => {
    it("finds button by extra selector", () => {
      const container = document.createElement("div")
      const button = document.createElement("button")
      button.setAttribute("data-testid", "send-button")
      container.appendChild(button)
      document.body.appendChild(container)

      const found = findSendButton(container, ["button[data-testid='send-button']"])
      expect(found).toBe(button)
    })

    it("finds button by aria-label containing 'send' or 'submit'", () => {
      const container = document.createElement("div")
      const button = document.createElement("button")
      button.setAttribute("aria-label", "Send prompt to AI")
      container.appendChild(button)
      document.body.appendChild(container)

      const found = findSendButton(container)
      expect(found).toBe(button)
    })

    it("clicks send button when ready", async () => {
      const container = document.createElement("div")
      const button = document.createElement("button")
      button.setAttribute("data-testid", "send-button")
      let clicked = false
      button.addEventListener("click", () => {
        clicked = true
      })
      container.appendChild(button)
      document.body.appendChild(container)

      await clickSendWhenReady(container, button, ["button[data-testid='send-button']"], 500)
      expect(clicked).toBe(true)
    })

    it("skips hidden and aria-disabled send buttons to find the visible enabled button", () => {
      const container = document.createElement("div")

      const hiddenWrap = document.createElement("div")
      hiddenWrap.style.display = "none"
      const hiddenBtn = document.createElement("button")
      hiddenBtn.type = "submit"
      hiddenWrap.appendChild(hiddenBtn)

      const disabledBtn = document.createElement("button")
      disabledBtn.type = "submit"
      disabledBtn.setAttribute("aria-disabled", "true")

      const visibleBtn = document.createElement("button")
      visibleBtn.type = "submit"

      container.appendChild(hiddenWrap)
      container.appendChild(disabledBtn)
      container.appendChild(visibleBtn)
      document.body.appendChild(container)

      const found = findSendButton(container, ["button[type='submit']"])
      expect(found).toBe(visibleBtn)
    })

    it("aborts clickSendWhenReady without clicking or pressing Enter when guarded", async () => {
      const container = document.createElement("div")
      const editor = document.createElement("div")
      let enterDispatched = false
      editor.addEventListener("keydown", () => {
        enterDispatched = true
      })
      container.appendChild(editor)
      document.body.appendChild(container)

      const sent = await clickSendWhenReady(
        container,
        editor,
        ["button[type='submit']"],
        120,
        {
          canSend: () => false
        }
      )

      expect(sent).toBe(false)
      expect(enterDispatched).toBe(false)
    })
  })

  describe("image attachment helpers", () => {
    const testBase64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="

    it("converts dataUrl to File object correctly", () => {
      const { dataUrlToFile } = require("../../src/contents/lib/dom-helpers")
      const file = dataUrlToFile(testBase64, "pixel.png", "image/png")

      expect(file).toBeInstanceOf(File)
      expect(file.name).toBe("pixel.png")
      expect(file.type).toBe("image/png")
      expect(file.size).toBeGreaterThan(0)
    })

    it("returns null instead of an empty File for an undecodable dataUrl", () => {
      const { dataUrlToFile } = require("../../src/contents/lib/dom-helpers")

      expect(dataUrlToFile("data:image/png;base64,", "bad.png")).toBeNull()
      expect(dataUrlToFile("not-a-data-url", "bad.png")).toBeNull()
    })

    it("attaches images by dispatching a paste event on the editor", async () => {
      const { attachImagesToEditor } = require("../../src/contents/lib/dom-helpers")
      const editor = document.createElement("div")
      editor.setAttribute("contenteditable", "true")
      document.body.appendChild(editor)

      let pasteEventReceived = false
      editor.addEventListener("paste", (e) => {
        pasteEventReceived = true
        e.preventDefault()
      })

      await attachImagesToEditor(
        editor,
        [{ name: "test.png", type: "image/png", dataUrl: testBase64 }],
        200
      )

      expect(pasteEventReceived).toBe(true)
    })
  })
})

