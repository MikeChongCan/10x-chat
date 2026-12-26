async ({ text }: { text: string }) => {
  const visible = (el: Element): el is HTMLElement => {
    if (!(el instanceof HTMLElement) || el.closest('[hidden], [aria-hidden="true"]')) return false;
    for (let node: HTMLElement | null = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  };
  const candidates = [
    ...document.querySelectorAll('div[role="textbox"][contenteditable="true"]'),
  ].filter(visible);
  const ed = candidates[0];
  if (!ed || typeof text !== 'string') return { ok: false, len: 0 };
  ed.focus();
  const range = document.createRange();
  range.selectNodeContents(ed);
  const selection = getSelection() as Selection;
  selection.removeAllRanges();
  selection.addRange(range);
  document.execCommand('selectAll', false);
  if (!ed.matches('[data-lexical-editor="true"]')) {
    const ok = document.execCommand('insertText', false, text);
    const actual = ed.innerText;
    return { ok: ok && actual === text, len: actual.length };
  }

  const wait = () => new Promise((done) => setTimeout(done, 50));
  await wait();
  const clipboardData = new window.DataTransfer();
  clipboardData.setData('text/plain', text);
  ed.dispatchEvent(
    new window.ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
  );

  // The last BR is a caret placeholder, even when Lexical leaves it unmarked.
  const read = () => {
    const paragraphs = ed.querySelectorAll('p');
    if (!paragraphs.length) return ed.innerText;
    return [...paragraphs]
      .map((p) =>
        [...p.childNodes]
          .map((node) => (node.nodeName === 'BR' && node !== p.lastChild ? '\n' : node.textContent))
          .join(''),
      )
      .join('\n');
  };
  const deadline = Date.now() + 3000;
  let actual = read();
  while (actual !== text && Date.now() < deadline) {
    await wait();
    actual = read();
  }
  return { ok: actual === text, len: actual.length };
};
