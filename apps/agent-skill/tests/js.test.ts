import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Window } from 'happy-dom';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizeHelperJs } from '../skills/10x-chat/bin/strip-ts.ts';

const providers = [
  'gemini',
  'chatgpt',
  'claude',
  'grok',
  'perplexity',
  'notebooklm',
  'flow',
  'dreamina',
];
const models: Record<string, string> = {
  gemini: '4 Argon',
  chatgpt: 'Thinking',
  claude: 'Opus',
  grok: 'Heavy',
  perplexity: 'Sonar Pro',
  flow: 'Veo 3.1 - Quality',
  dreamina: 'Seedance 2.0',
};
let win: Window;
function run(provider: string, file: string, arg?: unknown) {
  const source = readFileSync(`skills/10x-chat-${provider}/js/${file}.ts`, 'utf8');
  const src = normalizeHelperJs(
    ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText,
  );
  return new Function(`return ${src}`)()(arg);
}
function setup(provider: string, fixture = 'ready') {
  win = new Window({ url: `https://${provider}.example/` });
  win.document.write(readFileSync(`tests/fixtures/${provider}/${fixture}.html`, 'utf8'));
  for (const key of [
    'window',
    'document',
    'location',
    'HTMLElement',
    'HTMLTextAreaElement',
    'HTMLInputElement',
    'KeyboardEvent',
    'PointerEvent',
    'sessionStorage',
  ]) {
    vi.stubGlobal(key, key === 'window' ? win : (win as unknown as Record<string, unknown>)[key]);
  }
  vi.stubGlobal('getComputedStyle', win.getComputedStyle.bind(win));
  vi.stubGlobal('getSelection', win.getSelection.bind(win));
  // happy-dom has no editing engine. Emulate only execCommand here. Assert its
  // calls below, so a textContent assignment cannot pass the insertion test.
  Object.defineProperty(win.document, 'execCommand', {
    value: vi.fn((command: string, _ui: boolean, value: string) => {
      if (command === 'insertText') {
        const ed = win.document.activeElement as unknown as HTMLElement;
        if (ed.tagName === 'TEXTAREA') (ed as HTMLTextAreaElement).value = value;
        else {
          ed.replaceChildren(
            ...(value.split('\n').map((line) => {
              const block = win.document.createElement('div');
              block.textContent = line;
              return block;
            }) as unknown as Node[]),
          );
        }
        ed.dispatchEvent(new win.Event('input', { bubbles: true }) as unknown as Event);
      }
      return true;
    }),
  });
}
afterEach(() => {
  win?.happyDOM.abort();
  vi.unstubAllGlobals();
});

for (const provider of providers) {
  describe(provider, () => {
    beforeEach(() => setup(provider));
    it('returns the exact state contract', () => {
      const state = run(provider, 'state');
      expect(Object.keys(state).sort()).toEqual(
        [
          'provider',
          'url',
          'loggedIn',
          'composer',
          'generating',
          'model',
          'blocked',
          'blockedText',
        ].sort(),
      );
      expect(state).toEqual({
        provider,
        url: `https://${provider}.example/`,
        loggedIn: true,
        composer: true,
        generating: false,
        model: models[provider] ?? null,
        blocked: null,
        blockedText: null,
      });
    });
    it('inserts the whole multiline prompt without sending', async () => {
      const clicked = vi.fn();
      win.document.addEventListener('click', clicked);
      const prompt = 'Line one\nLine two "quoted"\nLine three 😀';
      expect(await run(provider, 'insert', { text: prompt })).toEqual({
        ok: true,
        len: prompt.length,
      });
      expect((win.document as unknown as Document).execCommand).toHaveBeenNthCalledWith(
        1,
        'selectAll',
        false,
      );
      expect((win.document as unknown as Document).execCommand).toHaveBeenNthCalledWith(
        2,
        'insertText',
        false,
        prompt,
      );
      expect(clicked).not.toHaveBeenCalled();
      const active = win.document.activeElement;
      expect(active?.getAttribute('data-placeholder')).not.toBe('Upload reference');
      expect(
        (active as unknown as HTMLTextAreaElement).value ??
          (active as unknown as HTMLElement)?.innerText,
      ).toBe(prompt);
    });
    it('sends once and rejects disabled send controls', () => {
      const clicked = vi.fn();
      win.document.addEventListener('click', clicked);
      expect(run(provider, 'send')).toEqual({ ok: true });
      expect(clicked).toHaveBeenCalledTimes(1);
      win.document.querySelectorAll('button').forEach((button) => {
        button.disabled = true;
      });
      expect(run(provider, 'send')).toMatchObject({ ok: false });
      expect(clicked).toHaveBeenCalledTimes(1);
    });
    it('recognizes generation and ignores hidden stop controls', () => {
      win.document.body.insertAdjacentHTML(
        'beforeend',
        '<button aria-label="Stop generating">Stop</button>',
      );
      expect(run(provider, 'state').generating).toBe(true);
      win.document.querySelector('[aria-label="Stop generating"]')?.setAttribute('hidden', '');
      expect(run(provider, 'state').generating).toBe(false);
    });
    it.each([
      ['captcha', 'Captcha challenge'],
      ['verify', 'Verify you are human'],
      ['2fa', 'Verification code'],
      ['consent', 'Cookie consent'],
      ['quota', 'Quota limit reached'],
      ['upgrade', 'Upgrade plan'],
      ['other', 'Permission needed'],
    ])('reports %s', (blocked, text) => {
      win.document.body.insertAdjacentHTML('beforeend', `<div role="dialog">${text}</div>`);
      expect(run(provider, 'state')).toMatchObject({ blocked, blockedText: text });
    });
    it('ignores controls inside a hidden parent', () => {
      win.document.body.insertAdjacentHTML(
        'beforeend',
        '<div style="display:none"><button aria-label="Stop generating">Stop</button><button>Sign in</button></div>',
      );
      expect(run(provider, 'state')).toMatchObject({ generating: false, loggedIn: true });
    });
    it('detects signed-out and missing controls', async () => {
      win.document.body.insertAdjacentHTML('beforeend', '<button>Sign in</button>');
      expect(run(provider, 'state').loggedIn).toBe(false);
      win.document.body.innerHTML = '';
      expect(run(provider, 'state')).toMatchObject({ composer: false, loggedIn: false });
      expect(await run(provider, 'insert', { text: 'test' })).toEqual({ ok: false, len: 0 });
      expect(run(provider, 'send')).toMatchObject({ ok: false });
      expect(run(provider, 'read')).toMatchObject({ text: '', images: [], links: [] });
    });
    it('extracts the last answer and source/media arrays', () => {
      const answer = run(provider, 'read');
      expect(answer.images).toBeInstanceOf(Array);
      expect(answer.links).toBeInstanceOf(Array);
      if (!['flow', 'dreamina'].includes(provider)) {
        expect(answer.text).toBe('Final answerSource');
        expect(answer.images).toEqual(['https://example.com/image.png']);
        expect(answer.links).toEqual(['https://example.com/source']);
      } else expect(answer.videos).toEqual([]);
    });
    if (provider !== 'notebooklm') {
      it('opens the model menu, lists labels, selects a model and skips locks', () => {
        expect(run(provider, 'open-models')).toEqual({ ok: true });
        expect(run(provider, 'models')).toContain(models[provider]);
        expect(run(provider, 'models')).toContain('Ultra locked [locked]');
        expect(run(provider, 'pick-model', { name: models[provider].toUpperCase() })).toEqual({
          ok: true,
          picked: models[provider],
        });
        expect(run(provider, 'pick-model', { name: 'Ultra locked' })).toEqual({
          ok: false,
          picked: null,
        });
        expect(run(provider, 'pick-model', { name: 'not present' })).toEqual({
          ok: false,
          picked: null,
        });
        win.document.body.innerHTML = '';
        expect(run(provider, 'open-models')).toEqual({ ok: false });
        expect(run(provider, 'models')).toEqual([]);
      });
    }
  });
}

describe('provider regressions', () => {
  it('waits for the Gemini Lexical editor to apply an insert', async () => {
    setup('gemini');
    const exec = (win.document as unknown as Document).execCommand as unknown as ReturnType<
      typeof vi.fn
    >;
    const apply = exec.getMockImplementation() as (...args: unknown[]) => boolean;
    // Lexical updates the DOM after execCommand returns.
    exec.mockImplementation((command: string, ui: boolean, value: string) => {
      if (command === 'insertText') setTimeout(() => apply(command, ui, value), 120);
      return true;
    });
    expect(await run('gemini', 'insert', { text: 'Late text' })).toEqual({ ok: true, len: 9 });
    expect(win.document.querySelector('[data-test-id="prompt-input"]')?.textContent).toBe(
      'Late text',
    );
  });
  it('fails a Gemini insert that never reaches the editor', async () => {
    setup('gemini');
    vi.useFakeTimers({ toFake: ['setTimeout', 'Date'] });
    (
      (win.document as unknown as Document).execCommand as unknown as ReturnType<typeof vi.fn>
    ).mockImplementation(() => true);
    const result = run('gemini', 'insert', { text: 'Lost text' });
    await vi.advanceTimersByTimeAsync(4000);
    expect(await result).toMatchObject({ ok: false });
    vi.useRealTimers();
  });
  it('reads only the Gemini answer body while the thought card streams', () => {
    setup('gemini');
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<section data-test-id="model-response" data-turn-status="streaming"><div data-testid="chat-thought-card"><span>Thinking about it</span></div></section>',
    );
    expect(run('gemini', 'read')).toMatchObject({ count: 3, text: '' });
    expect(run('gemini', 'state').generating).toBe(true);
  });
  it('still reads the legacy Gemini message-content answer', () => {
    setup('gemini');
    win.document.body.innerHTML = '<message-content>Legacy answer</message-content>';
    expect(run('gemini', 'read')).toMatchObject({ count: 1, text: 'Legacy answer' });
  });
  it('reports the Gemini model without the picker icon ligature', () => {
    setup('gemini');
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<button data-test-id="bard-mode-menu-button">Neon High<mat-icon>keyboard_arrow_down</mat-icon></button>',
    );
    win.document.querySelector('[aria-label^="Open mode picker"]')?.remove();
    expect(run('gemini', 'state').model).toBe('Neon High');
  });
  it('ignores an empty screen-reader alert', () => {
    for (const provider of providers) {
      setup(provider);
      win.document.body.insertAdjacentHTML(
        'beforeend',
        '<span class="sr-only" role="alert" aria-live="assertive"></span>',
      );
      expect(run(provider, 'state').blocked, provider).toBeNull();
    }
  });
  it('reads the 2026 ChatGPT MarkdownRoot answer and Send button', () => {
    setup('chatgpt');
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<div class="MarkdownRoot-rZKhxa"><p>New answer</p></div>',
    );
    expect(run('chatgpt', 'read').text).toBe('New answer');
    for (const el of win.document.querySelectorAll(
      '#composer-submit-button, [data-testid="send-button"], button[aria-label="Send prompt"]',
    ))
      el.remove();
    win.document.body.insertAdjacentHTML('beforeend', '<button aria-label="Send">Send</button>');
    expect(run('chatgpt', 'send')).toEqual({ ok: true });
  });
  it('replaces a ChatGPT draft without selecting or counting the app chips', async () => {
    setup('chatgpt', 'research-draft');
    const editor = win.document.querySelector('.ProseMirror');
    if (!editor) throw new Error('Missing editor');
    const exec = (win.document as unknown as Document).execCommand as unknown as ReturnType<
      typeof vi.fn
    >;
    // Replace only the selection and render newlines as ProseMirror paragraphs.
    exec.mockImplementation((command: string, _ui: boolean, value: string) => {
      const range = win.getSelection().getRangeAt(0);
      if (command === 'selectAll') range.selectNodeContents(editor);
      if (command === 'insertText') {
        range.deleteContents();
        const [first, ...rest] = value.split('\n');
        editor.lastElementChild?.append(first);
        for (const line of rest) {
          const p = win.document.createElement('p');
          p.textContent = line;
          editor.append(p);
        }
      }
      return true;
    });
    const text = 'Line one\n\nLine three 😀';
    const result = await run('chatgpt', 'insert', { text });
    expect(
      [...editor.querySelectorAll('[app-mention-name]')].map((chip) => chip.textContent),
    ).toEqual(['Deep research', 'Files']);
    expect([...editor.children].map((p) => p.textContent)).toEqual([
      'Deep research',
      'FilesLine one',
      '',
      'Line three 😀',
    ]);
    expect(result).toEqual({ ok: true, len: text.length });
  });
  it('suggests a Chat model for a disabled Deep research Send only with a prompt', () => {
    setup('chatgpt', 'research-disabled');
    const clicked = vi.fn();
    win.document.addEventListener('click', clicked);
    expect(run('chatgpt', 'send')).toMatchObject({
      ok: false,
      reason: 'deep-research-send-disabled',
      hint: expect.stringContaining('Chat model'),
    });
    const draft = win.document.querySelector('p')?.lastChild;
    if (draft) draft.textContent = ' ';
    expect(run('chatgpt', 'send')).toMatchObject({ ok: false, reason: 'no-send-button' });
    expect(clicked).not.toHaveBeenCalled();
  });
  it('skips the Deep research placeholder with or without a separate heading', () => {
    setup('chatgpt', 'research-panel');
    const pending = { count: 1, text: '', images: [], links: [] };
    expect(run('chatgpt', 'read')).toEqual(pending);
    const turn = win.document.querySelectorAll('[data-chatgpt-assistant-response]')[1];
    const status = turn.querySelector('[data-response-body]')?.textContent;
    turn.textContent = `ChatGPT said: ${status}`;
    expect(run('chatgpt', 'read')).toEqual(pending);
    const panel = win.document.querySelector('iframe');
    if (!panel) throw new Error('Missing research panel');
    turn.replaceChildren('Researching…', panel);
    expect(run('chatgpt', 'read')).toEqual(pending);
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<div data-chatgpt-assistant-response>Next answer</div>',
    );
    expect(run('chatgpt', 'read')).toMatchObject({ count: 2, text: 'Next answer' });
  });
  it('closes an open ChatGPT menu before sending', () => {
    setup('chatgpt', 'send-menu');
    const menu = win.document.querySelector('[role="menu"]');
    const button = win.document.querySelector(
      '#composer-submit-button',
    ) as unknown as HTMLButtonElement;
    const editor = win.document.querySelector('#prompt-textarea') as unknown as HTMLElement;
    editor.focus();
    const clicked = vi.fn();
    const keys: string[] = [];
    button.addEventListener('click', clicked);
    win.document.addEventListener('keydown', (event) => {
      const key = (event as unknown as KeyboardEvent).key;
      keys.push(key);
      expect(event.target).toBe(editor);
      if (key !== 'Escape') return;
      menu?.remove();
      button.hidden = false;
      button.disabled = false;
    });
    expect(run('chatgpt', 'send')).toEqual({ ok: true });
    expect(keys).toEqual(['Escape']);
    expect(clicked).toHaveBeenCalledTimes(1);
  });
  it('diagnoses a missing ChatGPT send button without pressing Enter', () => {
    setup('chatgpt', 'send-menu');
    const keys: string[] = [];
    const clicked = vi.fn();
    win.document.addEventListener('keydown', (event) =>
      keys.push((event as unknown as KeyboardEvent).key),
    );
    win.document.addEventListener('click', clicked);
    expect(run('chatgpt', 'send')).toEqual({
      ok: false,
      reason: 'no-send-button',
      menuOpen: true,
      editorLen: 'Menu prompt'.length,
      buttons: ['Attach file'],
    });
    expect(keys).toEqual(['Escape']);
    expect(clicked).not.toHaveBeenCalled();
  });
  it('never clicks a loose Send button outside the ChatGPT composer', () => {
    setup('chatgpt', 'send-menu');
    win.document.querySelector('[role="menu"]')?.remove();
    win.document.body.insertAdjacentHTML(
      'afterbegin',
      '<button aria-label="Send feedback">Feedback</button>',
    );
    const clicked = vi.fn();
    win.document.querySelector('[aria-label="Send feedback"]')?.addEventListener('click', clicked);
    expect(run('chatgpt', 'send')).toMatchObject({
      ok: false,
      reason: 'no-send-button',
      menuOpen: false,
    });
    expect(clicked).not.toHaveBeenCalled();
  });
  it('leaves an open ChatGPT dialog alone when the send button is ready', () => {
    setup('chatgpt', 'send-menu');
    const button = win.document.querySelector(
      '#composer-submit-button',
    ) as unknown as HTMLButtonElement;
    button.hidden = false;
    button.disabled = false;
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<div role="dialog" data-state="open">Research plan</div>',
    );
    const keys: string[] = [];
    win.document.addEventListener('keydown', (event) =>
      keys.push((event as unknown as KeyboardEvent).key),
    );
    const clicked = vi.fn();
    button.addEventListener('click', clicked);
    expect(run('chatgpt', 'send')).toEqual({ ok: true });
    expect(keys).toEqual([]);
    expect(clicked).toHaveBeenCalledTimes(1);
  });
  it('reports menuOpen when a modal ChatGPT menu hides the composer', () => {
    setup('chatgpt', 'send-menu');
    win.document.querySelector('#composer')?.setAttribute('aria-hidden', 'true');
    expect(run('chatgpt', 'send')).toMatchObject({
      ok: false,
      reason: 'no-send-button',
      menuOpen: true,
    });
  });
  it('reads only the Claude markdown and the model label', () => {
    setup('claude');
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<div data-testid="assistant-message">Claude responded: X<div class="standard-markdown">Only this</div><span>just now</span></div><button aria-label="More options for AI video editing models"></button>',
    );
    expect(run('claude', 'read').text).toBe('Only this');
  });
  it('keeps every Claude markdown block in one message', () => {
    setup('claude');
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<div data-testid="assistant-message"><div class="standard-markdown">Part one</div><button>Tool</button><div class="standard-markdown">Part two <a href="https://src.example/">src</a></div></div>',
    );
    const answer = run('claude', 'read');
    expect(answer.text).toBe('Part one\n\nPart two src');
    expect(answer.links).toEqual(['https://src.example/']);
  });
  it('reads only the Grok response markdown', () => {
    setup('grok');
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<div class="message-bubble"><h2 class="sr-only">Grok</h2><div class="response-content-markdown">Only this</div></div>',
    );
    expect(run('grok', 'read').text).toBe('Only this');
  });
  it('reads the 2026-12 ChatGPT assistant response once, not per nested markdown', () => {
    setup('chatgpt');
    win.document.querySelector('[data-message-author-role="assistant"]')?.remove();
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<div data-chatgpt-assistant-response><div data-markdown-text-style="assistant-message" class="rZKhxa00"><p>New answer</p></div></div>',
    );
    expect(run('chatgpt', 'read')).toMatchObject({ count: 1, text: 'New answer' });
  });
  it('reads the 2026-12 Grok assistant message and Send button', () => {
    setup('grok');
    for (const el of win.document.querySelectorAll('.message-bubble, button[aria-label="Submit"]'))
      el.remove();
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<div data-testid="user-message" data-message-bubble>Question</div><div data-testid="assistant-message" data-message-bubble>Answer</div><button aria-label="Send">Send</button>',
    );
    expect(run('grok', 'read')).toMatchObject({ count: 1, text: 'Answer' });
    expect(run('grok', 'send')).toEqual({ ok: true });
  });
  it('lists 2026-12 Grok checkbox menu items and locks Heavy', () => {
    setup('grok');
    for (const el of win.document.querySelectorAll('[role="menu"]')) el.remove();
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<div role="menu"><div role="menuitemcheckbox">Expert</div><div role="menuitemcheckbox">HeavyRequires SuperGrok Heavy</div></div>',
    );
    expect(run('grok', 'models')).toEqual(['Expert', 'HeavyRequires SuperGrok Heavy [locked]']);
    expect(run('grok', 'pick-model', { name: 'Expert' }).ok).toBe(true);
  });
  it('does not take a chat title that contains "model" as the model', () => {
    setup('grok');
    win.document.querySelector('button[aria-label="Model select"]')?.remove();
    win.document.body.insertAdjacentHTML(
      'afterbegin',
      '<button aria-label="Actions for Best Open Source Design Model"></button><button aria-label="Model: Expert">Expert</button>',
    );
    expect(run('grok', 'state').model).toBe('Expert');
    win.document
      .querySelector('button[aria-label="Model: Expert"]')
      ?.addEventListener('click', () => {
        win.document.body.dataset.opened = 'expert';
      });
    expect(run('grok', 'open-models')).toEqual({ ok: true });
    expect(win.document.body.dataset.opened).toBe('expert');
    setup('perplexity');
    win.document.body.insertAdjacentHTML(
      'afterbegin',
      '<button aria-label="Apple Foundation Models vs Android ML Kit GenAI: a native SDK matrix"></button><button aria-label="Model">Model</button>',
    );
    expect(run('perplexity', 'state').model).toBe('Model');
  });
  it.each([
    [0, 'a\nb'],
    [1, 'a\nb\n'],
    [2, 'a\n\nb\n\n'],
  ])('replaces a Perplexity draft with %i trailing newlines', async (trailing, prompt) => {
    setup('perplexity', 'lexical');
    const editor = win.document.querySelector('[data-lexical-editor]');
    const rendered = win.document.getElementById(`trailing-${trailing}`);
    if (!editor || !(rendered instanceof win.HTMLTemplateElement))
      throw new Error('Missing Lexical fixture');
    editor.addEventListener('paste', (event) => {
      if (!event.bubbles || !event.cancelable) return;
      event.preventDefault();
      const text = (event as InstanceType<typeof win.ClipboardEvent>).clipboardData?.getData(
        'text/plain',
      );
      if (text === prompt) setTimeout(() => editor.replaceChildren(rendered.content), 120);
    });
    expect(await run('perplexity', 'insert', { text: prompt })).toEqual({
      ok: true,
      len: prompt.length,
    });
    expect(editor.querySelector('p')?.textContent).toBe('ab');
    expect((win.document as unknown as Document).execCommand).toHaveBeenCalledWith(
      'selectAll',
      false,
    );
  });
  it('reports the actual Perplexity draft length when Lexical ignores paste', async () => {
    setup('perplexity', 'lexical');
    vi.useFakeTimers({ toFake: ['setTimeout', 'Date'] });
    try {
      const result = run('perplexity', 'insert', { text: 'Other' });
      await vi.advanceTimersByTimeAsync(4000);
      expect(await result).toEqual({ ok: false, len: 5 });
    } finally {
      vi.useRealTimers();
    }
  });
  it('counts answers so a follow-up can skip the old one', () => {
    for (const provider of providers) {
      setup(provider);
      expect(typeof run(provider, 'read').count, provider).toBe('number');
    }
  });
  it('matches Gemini Flash without confusing Flash-Lite', () => {
    setup('gemini');
    expect(run('gemini', 'pick-model', { name: 'Flash' })).toEqual({
      ok: true,
      picked: '3.8 Flash',
    });
  });
  it('lists and picks 2026-12 Gemini modes by their model sublabel', () => {
    setup('gemini');
    for (const el of win.document.querySelectorAll(
      'gem-menu-item, [data-test-id^="bard-mode-option-"]',
    ))
      el.remove();
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<div popover><gem-menu-item data-mode-id="a" data-test-id="bard-mode-option-a"><span class="label">Deeper analysis</span><div class="sublabel">4 Neon</div></gem-menu-item><gem-menu-item data-mode-id="upsell_MODE_CATEGORY_ULTRA" data-test-id="bard-mode-option-upsell_MODE_CATEGORY_ULTRA"><span class="label">Code &amp; complex work</span><div class="sublabel">4 Carbon</div></gem-menu-item></div>',
    );
    expect(run('gemini', 'models')).toEqual([
      'Deeper analysis (4 Neon)',
      'Code & complex work (4 Carbon) [locked]',
    ]);
    expect(run('gemini', 'pick-model', { name: 'Neon' })).toEqual({
      ok: true,
      picked: 'Deeper analysis',
    });
    expect(run('gemini', 'pick-model', { name: 'Carbon' }).ok).toBe(false);
  });
  it('keeps legacy Gemini aliases', () => {
    setup('gemini');
    expect(run('gemini', 'pick-model', { name: 'Fast' }).picked).toBe('3.5 Flash-Lite');
    expect(run('gemini', 'pick-model', { name: 'Thinking' }).picked).toBe('3.8 Flash');
  });
  it('reports a ChatGPT overlay', () => {
    setup('chatgpt');
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<div id="modal-no-auth-login">Not now</div>',
    );
    expect(run('chatgpt', 'state')).toMatchObject({ blocked: 'other', blockedText: 'Not now' });
  });
  it('opens the combined Dreamina aspect/resolution control', () => {
    setup('dreamina');
    expect(run('dreamina', 'open-aspect')).toEqual({ ok: true });
  });
  it('reports the Gemini Notebook trynow and about pages as signed out', () => {
    for (const path of ['trynow', 'about']) {
      setup('notebooklm');
      win.happyDOM.setURL(`https://notebook.google.com/${path}`);
      expect(run('notebooklm', 'state').loggedIn).toBe(false);
    }
    setup('notebooklm');
    win.happyDOM.setURL('https://notebook.google.com/notebook/abc');
    expect(run('notebooklm', 'state').loggedIn).toBe(true);
  });
  it('reports a Try Gemini Notebook landing button as signed out', () => {
    setup('notebooklm');
    win.document.body.insertAdjacentHTML('beforeend', '<a href="/trynow">Try Gemini Notebook</a>');
    expect(run('notebooklm', 'state').loggedIn).toBe(false);
  });
  it('requires positive Dreamina login evidence', () => {
    setup('dreamina');
    win.document.querySelector('#SiderMenuCredit')?.remove();
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<img class="avatar" src="https://example.com/avatar">',
    );
    expect(run('dreamina', 'state').loggedIn).toBe(false);
  });
  it('rejects Dreamina wrapper-disabled models', () => {
    setup('dreamina');
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<div class="lv-select-option-wrapper-disabled"><div class="lv-select-option">Seedance 1.5 Pro</div></div>',
    );
    expect(run('dreamina', 'models')).toContain('Seedance 1.5 Pro [locked]');
    expect(run('dreamina', 'pick-model', { name: 'Seedance 1.5 Pro' }).ok).toBe(false);
  });
  it('reads only a new Dreamina result with the submitted prompt', () => {
    setup('dreamina');
    run('dreamina', 'insert', { text: 'A bird flies' });
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<article>A bird flies<div class="responsive-video-grid"><video src="https://cdn.example/video/old.mp4"></video></div></article>',
    );
    run('dreamina', 'send');
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<article>A different prompt<div class="responsive-video-grid"><video src="https://cdn.example/video/wrong.mp4"></video></div></article><article>A bird flies<div class="responsive-video-grid"><video src="https://capcutstatic.com/capcut-web-login-static/spinner.mp4"></video></div></article>',
    );
    expect(run('dreamina', 'read').videos).toEqual([]);
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<article>A bird flies<div class="responsive-video-grid"><video src="https://cdn.example/video/new.mp4"></video></div></article>',
    );
    delete (win as unknown as { __tenxRequest?: unknown }).__tenxRequest;
    expect(run('dreamina', 'read').videos).toEqual(['https://cdn.example/video/new.mp4']);
  });
  it('excludes existing Flow video URLs', () => {
    setup('flow');
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<video src="https://example.com/old.mp4"></video>',
    );
    run('flow', 'send');
    win.document.body.insertAdjacentHTML(
      'beforeend',
      '<video src="https://example.com/new.mp4"></video>',
    );
    expect(run('flow', 'read').videos).toEqual(['https://example.com/new.mp4']);
  });
});

describe('shell contracts', () => {
  it('checks all helper shell syntax', () => {
    for (const file of ['js', 'open', 'wait', 'bridge', 'page', 'cdp-id']) {
      execFileSync('bash', ['-n', `skills/10x-chat/bin/${file}.sh`]);
    }
  });
  it('rejects invalid page IDs before invoking the browser', () => {
    for (const file of ['js', 'wait']) {
      expect(
        spawnSync('bash', [
          `skills/10x-chat/bin/${file}.sh`,
          'invalid',
          resolve('skills/10x-chat-gemini'),
        ]).status,
      ).toBe(2);
    }
  });
});

// Exercise the real shell scripts with a local mcporter stub. No browser calls.
describe('shell transport and polling', () => {
  let temp: string;
  let env: NodeJS.ProcessEnv;
  beforeEach(() => {
    temp = mkdtempSync(join(tmpdir(), '10x-chat-shell-'));
    const mock = `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
if (args.includes('chrome-existing.new_page')) {
  process.stdout.write('1: https://old.example\\n27: https://new.example [selected]\\n');
} else {
  const request = JSON.parse(args[args.indexOf('--args') + 1]);
  if (process.env.MOCK_TRANSPORT === 'eval') {
    const value = new Function('return ' + request.function)()();
    const fence = String.fromCharCode(96).repeat(3);
    const text = 'Script ran on page and returned:\\n' + fence + 'json\\n' + JSON.stringify(value) + '\\n' + fence;
    process.stdout.write(JSON.stringify({content:[{type:'text', text}]}));
  } else {
    const countFile = process.env.MOCK_COUNT;
    let count = Number(fs.existsSync(countFile) ? fs.readFileSync(countFile, 'utf8') : 0);
    const isState = request.function.includes('blockedText');
    if (isState) fs.writeFileSync(countFile, String(++count));
    const mode = process.env.MOCK_TRANSPORT;
    const value = isState ? { loggedIn: mode !== 'login' && !(mode === 'login-blip' && count === 1) && !(mode === 'login-flap' && count % 2 === 1) && !(mode === 'login-two' && count <= 2), blocked: mode === 'blocked' || ((mode === 'blocked-blip' || mode === 'blocked-then-empty') && count === 1) ? 'quota' : null, generating: mode === 'timeout' || (mode === 'reset' && count === 3), blockedText: null } : {count: 1, text: mode === 'empty' || mode === 'image' || mode === 'blocked-then-empty' ? '' : 'Final answer', images: mode === 'image' ? ['https://img.example/a.png'] : [], links: []};
    process.stdout.write(JSON.stringify(value));
  }
}
`;
    writeFileSync(join(temp, 'bunx'), mock, { mode: 0o755 });
    // REAL_SLEEP=1 keeps real timing for deadline tests; other tests skip the waits.
    writeFileSync(
      join(temp, 'sleep'),
      '#!/usr/bin/env bash\n[[ -n "$REAL_SLEEP" ]] && exec /bin/sleep "$@"\nexit 0\n',
      { mode: 0o755 },
    );
    env = {
      ...process.env,
      PATH: `${temp}:${process.env.PATH}`,
      MOCK_COUNT: join(temp, 'count'),
      TENX_BRIDGE_SOCK: join(temp, 'missing.sock'),
    };
  });
  afterEach(() => rmSync(temp, { recursive: true, force: true }));
  function shell(name: string, args: string[], mode: string, extra: NodeJS.ProcessEnv = {}) {
    return spawnSync('bash', [`skills/10x-chat/bin/${name}.sh`, ...args], {
      env: { ...env, MOCK_TRANSPORT: mode, ...extra },
      encoding: 'utf8',
      timeout: 10000,
    });
  }
  it('sends file text with default null and decodes fenced MCP content', () => {
    const file = join(temp, 'function.js');
    writeFileSync(file, '(arg) => ({ ok: true, arg });\n');
    const result = shell('js', ['27', file], 'eval');
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ ok: true, arg: null });
    // biome-ignore lint/suspicious/noTemplateCurlyInString: Check literal input, not code.
    const arg = { text: 'one\ntwo "quoted" \n`literal` ${notCode}', files: [] };
    const withArg = shell('js', ['27', file, JSON.stringify(arg)], 'eval');
    expect(withArg.status, withArg.stderr).toBe(0);
    expect(JSON.parse(withArg.stdout)).toEqual({ ok: true, arg });
  });
  it('transpiles TypeScript files before browser evaluation', () => {
    const file = join(temp, 'function.ts');
    writeFileSync(file, '(arg: { text: string } | null) => ({ ok: true, text: arg?.text });\n');
    const result = shell('js', ['27', file, JSON.stringify({ text: 'typed' })], 'eval');
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ ok: true, text: 'typed' });
  });
  it('opens a page and prints only the selected ID', () => {
    const result = shell('open', ['https://new.example'], 'eval');
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toBe('27\n');
  });
  it.each([
    ['blocked', 3],
    ['login', 4],
    ['timeout', 124],
    ['empty', 124],
  ])('returns %s exit code', (mode, code) => {
    const result = shell('wait', ['27', resolve('skills/10x-chat-gemini'), '1'], String(mode));
    expect(result.status, result.stderr).toBe(code);
    if (code !== 124) expect(JSON.parse(result.stdout)).toHaveProperty('loggedIn');
  });
  it.each([
    'login-blip',
    'blocked-blip',
  ])('ignores a one-poll %s during navigation and finishes the answer', (mode) => {
    const result = shell('wait', ['27', resolve('skills/10x-chat-gemini'), '10'], mode);
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout).text).toBe('Final answer');
  });
  it.each(['login-two', 'login-flap'])('still exits 4 for a %s logout', (mode) => {
    const result = shell('wait', ['27', resolve('skills/10x-chat-gemini'), '10'], mode);
    expect(result.status, result.stderr).toBe(4);
    expect(JSON.parse(result.stdout).loggedIn).toBe(false);
  });
  it.each([
    ['login', 4],
    ['blocked', 3],
  ])('confirms a persistent %s within a 1 s deadline using real sleep', (mode, code) => {
    const result = shell('wait', ['27', resolve('skills/10x-chat-gemini'), '1'], String(mode), {
      REAL_SLEEP: '1',
    });
    expect(result.status, result.stderr).toBe(code);
  });
  it('times out with 124, not a stale block, when the page recovered before the deadline', () => {
    const result = shell(
      'wait',
      // 3 s: block, then one clean poll, then the deadline before a second clean poll.
      ['27', resolve('skills/10x-chat-gemini'), '3'],
      'blocked-then-empty',
      {
        REAL_SLEEP: '1',
      },
    );
    expect(result.status, result.stdout).toBe(124);
  });
  it('finishes an image-only answer', () => {
    const result = shell('wait', ['27', resolve('skills/10x-chat-gemini'), '10'], 'image');
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout).images).toEqual(['https://img.example/a.png']);
  });
  it('waits past the previous answer with MIN_COUNT', () => {
    const gemini = resolve('skills/10x-chat-gemini');
    expect(shell('wait', ['27', gemini, '1'], 'stable', { MIN_COUNT: '2' }).status).toBe(124);
    const ok = shell('wait', ['27', gemini, '10'], 'stable', { MIN_COUNT: '1' });
    expect(ok.status, ok.stderr).toBe(0);
    expect(shell('wait', ['27', gemini, '1'], 'stable', { MIN_COUNT: 'x' }).status).toBe(2);
  });
  it('requires two stable polls and resets stability during generation', () => {
    const result = shell('wait', ['27', resolve('skills/10x-chat-gemini'), '10'], 'reset');
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout).text).toBe('Final answer');
    expect(Number(readFileSync(join(temp, 'count'), 'utf8'))).toBe(5);
  });
});
