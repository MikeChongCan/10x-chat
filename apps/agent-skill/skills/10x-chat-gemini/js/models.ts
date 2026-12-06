() => {
  const visible = (el: Element): el is HTMLElement => {
    if (!(el instanceof HTMLElement) || el.closest('[hidden], [aria-hidden="true"]')) return false;
    for (let node: HTMLElement | null = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  };
  return [
    ...document.querySelectorAll(
      '[popover] gem-menu-item, gem-menu-item[data-mode-id], [data-test-id^="bard-mode-option-"]',
    ),
  ]
    .filter(visible)
    .map(
      (el) =>
        // 2026-12: the label is a purpose ("Deeper analysis"); the sublabel names the model ("4 Neon").
        `${el.querySelector('.label')?.textContent?.trim() ?? (el.textContent ?? '').trim()}${/^\d/.test(el.querySelector('.sublabel')?.textContent?.trim() ?? '') ? ` (${el.querySelector('.sublabel')?.textContent?.trim()})` : ''}${el.matches('[disabled], [aria-disabled="true"], .lv-select-option-wrapper-disabled, [data-mode-id^="upsell"]') || el.closest('.lv-select-option-wrapper-disabled') ? ' [locked]' : ''}`,
    );
};
