async ({ text }: { text: string }) => {
  const visible = (el: Element): el is HTMLElement => {
    if (!(el instanceof HTMLElement) || el.closest('[hidden], [aria-hidden="true"]')) return false;
    for (let node: HTMLElement | null = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  };
  const ed = [
    ...document.querySelectorAll(
      '[data-test-id="prompt-input"], div[contenteditable="true"][role="textbox"][aria-label="Ask Gemini"], [data-lexical-editor="true"][contenteditable="true"], rich-textarea .ql-editor, .ql-editor[contenteditable="true"]',
    ),
  ].filter(visible)[0];
  if (!ed || typeof text !== 'string') return { ok: false, len: 0 };
  ed.focus();
  const range = document.createRange();
  range.selectNodeContents(ed);
  const selection = getSelection() as Selection;
  selection.removeAllRanges();
  selection.addRange(range);
  document.execCommand('selectAll', false);
  const inserted = document.execCommand('insertText', false, text);
  // Lexical applies the edit asynchronously: execCommand returns true while the editor
  // is still empty. Wait until the text is in the editor and Send is enabled.
  const squash = (value: string) => value.replace(/\s+/g, '');
  const read = () => ed.innerText ?? ed.textContent ?? '';
  const sendReady = () =>
    [
      ...document.querySelectorAll(
        'button[data-test-id="send-button"], button[aria-label*="Send" i], button.send-button',
      ),
    ].some(
      (el) =>
        visible(el) &&
        !(el as HTMLButtonElement).disabled &&
        el.getAttribute('aria-disabled') !== 'true' &&
        !el.classList.contains('lv-btn-disabled'),
    );
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline && !(squash(ed.textContent ?? '') === squash(text) && sendReady()))
    await new Promise((done) => setTimeout(done, 50));
  const landed = squash(ed.textContent ?? '') === squash(text) && sendReady();
  return { ok: inserted && landed, len: read().length };
};
