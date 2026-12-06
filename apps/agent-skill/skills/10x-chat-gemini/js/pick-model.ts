({ name }: { name: string }) => {
  const visible = (el: Element): el is HTMLElement => {
    if (!(el instanceof HTMLElement) || el.closest('[hidden], [aria-hidden="true"]')) return false;
    for (let node: HTMLElement | null = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  };
  const key = (text: string) =>
    text
      .toLowerCase()
      .replace(/\b(?:gemini|gpt)\b/g, '')
      .replace(/\d+(?:\.\d+)*/g, '')
      .replace(/[^a-z]+/g, ' ')
      .trim()
      .replace(/^fast$/, 'flash lite')
      .replace(/^thinking$/, 'flash');
  const items = [
    ...document.querySelectorAll(
      '[popover] gem-menu-item, gem-menu-item[data-mode-id], [data-test-id^="bard-mode-option-"]',
    ),
  ].filter(visible);
  // Match the purpose label ("Deeper analysis") or the model sublabel ("4 Neon").
  const names = (el: Element) =>
    [
      el.querySelector('.label')?.textContent ?? el.textContent ?? '',
      el.querySelector('.sublabel')?.textContent ?? '',
    ]
      .map((text) => text.trim())
      .filter(Boolean);
  const item =
    items.find((el) =>
      names(el).some((text) => text.toLowerCase() === name.trim().toLowerCase()),
    ) ?? items.find((el) => names(el).some((text) => key(text) === key(name)));
  if (
    !item ||
    item.matches(
      '[disabled], [aria-disabled="true"], .lv-select-option-wrapper-disabled, [data-mode-id^="upsell"]',
    ) ||
    item.closest('.lv-select-option-wrapper-disabled') ||
    /locked|upgrade/i.test(item.textContent ?? '')
  )
    return { ok: false, picked: null };
  item.click();
  return {
    ok: true,
    picked: (item.querySelector('.label')?.textContent ?? item.textContent ?? '').trim(),
  };
};
