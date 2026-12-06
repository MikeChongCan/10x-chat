() => {
  const visible = (el: Element): el is HTMLElement => {
    if (!(el instanceof HTMLElement) || el.closest('[hidden], [aria-hidden="true"]')) return false;
    for (let node: HTMLElement | null = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  };
  // Markup generations nest (a response holds its markdown), so keep only outermost matches.
  const all = [
    ...document.querySelectorAll(
      '[data-chatgpt-assistant-response], [data-message-author-role="assistant"], div.agent-turn .markdown, .markdown, [class*="MarkdownRoot-"]',
    ),
  ].filter(visible);
  const nodes = all.filter((el) => !all.some((other) => other !== el && other.contains(el)));
  const last = nodes.at(-1);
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
