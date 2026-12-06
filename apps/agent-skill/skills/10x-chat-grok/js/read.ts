() => {
  const visible = (el: Element): el is HTMLElement => {
    if (!(el instanceof HTMLElement) || el.closest('[hidden], [aria-hidden="true"]')) return false;
    for (let node: HTMLElement | null = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  };
  // 2026-12 Grok: assistant turns are [data-testid="assistant-message"].
  // Decide the markup from the page, not from the answer count, so the baseline and later
  // reads count the same thing.
  const nodes = [
    ...document.querySelectorAll(
      document.querySelector('[data-message-bubble], [data-testid="user-message"]')
        ? '[data-testid="assistant-message"]'
        : '.message-bubble',
    ),
  ].filter(visible);
  const bubble = nodes.at(-1);
  const last = (bubble?.querySelector('.response-content-markdown') ?? bubble) as
    | HTMLElement
    | undefined;
  const text = (last?.innerText ?? last?.textContent ?? '').trim();
  return {
    count: nodes.length,
    text,
    images: [...(last?.querySelectorAll('img') ?? [])]
      .filter(
        (img) =>
          !(
            img.naturalWidth > 0 &&
            img.naturalWidth < 64 &&
            img.naturalHeight > 0 &&
            img.naturalHeight < 64
          ),
      )
      .map((img) => img.currentSrc || img.src)
      .filter(Boolean),
    links: [...(last?.querySelectorAll('a[href]') ?? [])].map((a) => (a as HTMLAnchorElement).href),
  };
};
