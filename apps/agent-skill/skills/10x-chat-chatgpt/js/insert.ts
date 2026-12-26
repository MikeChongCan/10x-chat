({ text }: { text: string }) => {
  const visible = (el: Element): el is HTMLElement => {
    if (!(el instanceof HTMLElement) || el.closest('[hidden], [aria-hidden="true"]')) return false;
    for (let node: HTMLElement | null = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  };
  const candidates = [
    ...document.querySelectorAll(
      '#prompt-textarea, [data-testid="composer-input"], .ProseMirror[contenteditable="true"], textarea',
    ),
  ].filter(visible);
  const ed = candidates[0];
  if (!ed || typeof text !== 'string') return { ok: false, len: 0 };
  ed.focus();
  const chips = ed.querySelectorAll('[app-mention-name]');
  if (ed instanceof HTMLTextAreaElement || ed instanceof HTMLInputElement) ed.select();
  else {
    const range = document.createRange();
    range.selectNodeContents(ed);
    // Clear gaps before and between chips, then replace only the trailing draft.
    for (const chip of chips) {
      range.setEndBefore(chip);
      range.deleteContents();
      range.setStartAfter(chip);
    }
    range.setEnd(ed, ed.childNodes.length);
    const selection = getSelection() as Selection;
    selection.removeAllRanges();
    selection.addRange(range);
  }
  if (!chips.length) document.execCommand('selectAll', false);
  const ok = document.execCommand('insertText', false, text);
  if (chips.length) {
    // Chrome's innerText adds two line breaks between ProseMirror paragraphs.
    const remaining = ed.querySelectorAll('[app-mention-name]');
    if (remaining.length !== chips.length) return { ok: false, len: 0 };
    const tail = document.createRange();
    tail.selectNodeContents(ed);
    tail.setStartAfter(remaining[remaining.length - 1]);
    const draft = tail.cloneContents();
    const breaks = Math.max(0, draft.querySelectorAll('p').length - 1);
    return { ok, len: (draft.textContent ?? '').length + breaks };
  }
  return {
    ok,
    len: ((ed as HTMLTextAreaElement).value ?? ed.innerText ?? ed.textContent ?? '').length,
  };
};
