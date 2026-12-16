() => {
  const visible = (el: Element): el is HTMLElement => {
    if (!(el instanceof HTMLElement) || el.closest('[hidden], [aria-hidden="true"]')) return false;
    for (let node: HTMLElement | null = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  };
  // 2026-12: one <section data-test-id="model-response"> per answer. The answer body is
  // the [data-model-response-turn-id] child; it is absent while only the thought card
  // (chat-thought-card) shows, so text stays empty until the answer starts.
  // The old <message-content> element is the fallback.
  const sections = [...document.querySelectorAll('[data-test-id="model-response"]')].filter(
    visible,
  );
  const body = (section: Element) =>
    section.querySelector('[data-model-response-turn-id]') ??
    section.querySelector('message-content');
  const turns: { root: Element | undefined; body: Element | null | undefined }[] = sections.length
    ? sections.map((section) => ({ root: section, body: body(section) }))
    : [...document.querySelectorAll('message-content')]
        .filter(visible)
        .map((el) => ({ root: el, body: el }));
  const last = turns.at(-1);
  const el = last?.body as HTMLElement | null | undefined;
  const text = (el?.innerText ?? el?.textContent ?? '').trim();
  const inAnswer = (node: Element) =>
    !node.closest('[role="toolbar"], [data-testid="chat-thought-card"]');
  return {
    count: turns.length,
    text,
    images: [...(last?.root?.querySelectorAll('img') ?? [])]
      .filter(
        (img) =>
          inAnswer(img) &&
          !(
            img.naturalWidth > 0 &&
            img.naturalWidth < 64 &&
            img.naturalHeight > 0 &&
            img.naturalHeight < 64
          ),
      )
      .map((img) => img.currentSrc || img.src)
      .filter(Boolean),
    links: [...(last?.root?.querySelectorAll('a[href]') ?? [])]
      .filter(inAnswer)
      .map((a) => (a as HTMLAnchorElement).href),
  };
};
