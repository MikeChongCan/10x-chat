() => {
  const visible = (el: Element): el is HTMLElement => {
    if (!(el instanceof HTMLElement) || el.closest('[hidden], [aria-hidden="true"]')) return false;
    for (let node: HTMLElement | null = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  };
  // Thread titles in the sidebar can contain "model", so prefer the exact picker label.
  const button =
    [...document.querySelectorAll('button[aria-label="Model"]')].find((el) => visible(el)) ??
    [
      ...document.querySelectorAll('button[aria-label*="model" i], button[aria-label*="mode" i]'),
    ].find((el) => visible(el) && (el.getAttribute('aria-label') ?? '').length <= 40);
  if (!button) return { ok: false };
  // The menu opens on pointerdown (Radix-style), not on a bare click.
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup'])
    button.dispatchEvent(
      new PointerEvent(type, { bubbles: true, button: 0, pointerType: 'mouse' }),
    );
  (button as HTMLButtonElement).click();
  return { ok: true };
};
