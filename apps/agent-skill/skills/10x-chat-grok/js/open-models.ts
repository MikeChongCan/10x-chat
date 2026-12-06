() => {
  const visible = (el: Element): el is HTMLElement => {
    if (!(el instanceof HTMLElement) || el.closest('[hidden], [aria-hidden="true"]')) return false;
    for (let node: HTMLElement | null = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  };
  // Chat titles can contain "model", so prefer the exact picker labels.
  const button =
    [
      ...document.querySelectorAll(
        'button[aria-label^="Model:"], button[aria-label="Model select"]',
      ),
    ].find((el) => visible(el)) ??
    [...document.querySelectorAll('button[aria-label*="model" i]')].find(
      (el) => visible(el) && !/^Actions for /i.test(el.getAttribute('aria-label') ?? ''),
    );
  if (!button) return { ok: false };
  (button as HTMLButtonElement).click();
  return { ok: true };
};
