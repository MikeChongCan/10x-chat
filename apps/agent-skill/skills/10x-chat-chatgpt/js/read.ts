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
  // The research panel can be outside the turn. Its host message is only a status.
  const answers = nodes.filter(
    (el) =>
      !el.querySelector('iframe[title="Deep research" i]') &&
      !/^(?:ChatGPT said:\s*)?Deep Research has started working on your request\. The completed report will appear in the research panel\.$/i.test(
        (el.querySelector('[data-response-body]')?.textContent ?? el.textContent ?? '')
          .replace(/\s+/g, ' ')
          .trim(),
      ),
  );
  // Never substitute a prior answer when the newest turn is a research panel.
  const last = nodes.at(-1);
  if (last !== answers.at(-1)) return { count: answers.length, text: '', images: [], links: [] };
  const text = (last?.innerText ?? last?.textContent ?? '').trim();
  return {
    count: answers.length,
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
