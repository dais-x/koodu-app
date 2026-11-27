import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { compileModule } from 'svelte/compiler';
import { appearanceStorageKey, pigIconsStorageKey } from '../src/lib/utils/appearance.js';

export async function appearanceCases() {
  const generatedFile = resolve('.svelte-kit/ui-tests/appearance.mjs');
  const source = (await readFile('src/lib/stores/appearance.svelte.js', 'utf8'))
    .replace(/\$lib\/([^'"]+)/g, (_, relative) => pathToFileURL(resolve('src/lib', relative)).href);
  await mkdir(resolve('.svelte-kit/ui-tests'), { recursive: true });
  await writeFile(generatedFile, compileModule(source, { filename: 'appearance.svelte.js', generate: 'client' }).js.code);
  const { Appearance } = await import(pathToFileURL(generatedFile).href);
  after(() => unlink(generatedFile));
  const bootstrap = await readFile('static/appearance-init.js', 'utf8');
  const stylesheet = await readFile('src/lib/styles/global.css', 'utf8');
  function documentStub() {
    const meta = { content: '', setAttribute(name, value) { this[name] = value; } };
    return { documentElement: { dataset: {} }, meta, querySelector: () => meta };
  }
  function storageStub(entries = []) {
    const data = new Map(entries);
    return { data, getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  }

  test('theme and friendly-icon preferences update the page and persist independently across reloads', () => {
    const storage = storageStub([['unrelated-setting', 'retained']]); const document = documentStub();
    const appearance = new Appearance();
    assert.equal(appearance.ready, false);
    appearance.setDark(true); assert.equal(appearance.dark, false);
    appearance.initialize(document, storage);
    assert.equal(appearance.ready, true); assert.equal(appearance.dark, false); assert.equal(appearance.pigIcons, false);
    appearance.setDark(true); appearance.setPigIcons(false);
    assert.equal(document.documentElement.dataset.theme, 'dark');
    assert.equal(document.documentElement.dataset.pigIcons, 'off');
    assert.equal(document.meta.content, '#111814');
    assert.equal(storage.data.get(appearanceStorageKey), 'dark');
    assert.equal(storage.data.get(pigIconsStorageKey), 'off');
    assert.equal(storage.data.get('unrelated-setting'), 'retained');
    const reloaded = new Appearance(); const secondDocument = documentStub();
    reloaded.initialize(secondDocument, storage);
    assert.equal(reloaded.dark, true); assert.equal(reloaded.pigIcons, false);
    reloaded.setDark(false);
    assert.equal(storage.data.get(pigIconsStorageKey), 'off');
    assert.equal(secondDocument.meta.content, '#345C48');
    reloaded.setPigIcons(true);
    assert.equal(storage.data.get(appearanceStorageKey), 'light');
    assert.equal(secondDocument.documentElement.dataset.pigIcons, 'on');
  });

  test('early bootstrap restores valid preferences before hydration and rejects unknown stored values', () => {
    for (const [theme, icons, expectedTheme, expectedIcons] of [['dark', 'off', 'dark', 'off'], ['light', 'on', 'light', 'on'], ['invalid', 'invalid', 'light', 'off'], [null, null, 'light', 'off']]) {
      const document = documentStub(); const storage = storageStub([[appearanceStorageKey, theme], [pigIconsStorageKey, icons]]);
      runInNewContext(bootstrap, { document, localStorage: storage });
      assert.equal(document.documentElement.dataset.theme, expectedTheme);
      assert.equal(document.documentElement.dataset.pigIcons, expectedIcons);
      const appearance = new Appearance(); appearance.initialize(document, storage);
      assert.equal(appearance.dark, expectedTheme === 'dark');
      assert.equal(appearance.pigIcons, expectedIcons === 'on');
    }
  });

  test('blocked browser storage does not prevent theme or status-icon changes within the session', () => {
    const blocked = { getItem() { throw new Error('Blocked'); }, setItem() { throw new Error('Blocked'); } };
    const document = documentStub();
    assert.doesNotThrow(() => runInNewContext(bootstrap, { document, localStorage: blocked }));
    const appearance = new Appearance(); appearance.initialize(document, blocked);
    assert.equal(appearance.persistent, false);
    appearance.setDark(true); appearance.setPigIcons(false);
    assert.equal(appearance.dark, true); assert.equal(appearance.pigIcons, false);
    assert.equal(document.documentElement.dataset.theme, 'dark');
    assert.equal(document.documentElement.dataset.pigIcons, 'off');
    const unavailable = new Appearance(); unavailable.initialize(documentStub(), null);
    assert.equal(unavailable.persistent, false);
    assert.doesNotThrow(() => unavailable.setDark(true));
  });

  test('light and dark palette text, status labels and action colours meet normal-text contrast', () => {
    const tokens = block => Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(match => [match[1], match[2].trim()]));
    const light = tokens(stylesheet.match(/:root\s*\{([^}]+)\}/s)[1]);
    const dark = { ...light, ...tokens(stylesheet.match(/:root\[data-theme='dark'\]\s*\{([^}]+)\}/s)[1]) };
    function colour(palette, name) { const value = palette[name]; return value.startsWith('var(') ? colour(palette, value.slice(4, -1)) : value; }
    function luminance(hex) {
      const normal = hex.length === 4 ? '#' + [...hex.slice(1)].map(value => value + value).join('') : hex;
      const rgb = [1, 3, 5].map(index => parseInt(normal.slice(index, index + 2), 16) / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
      return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
    }
    const pairs = [['--text', '--canvas'], ['--text', '--surface'], ['--muted', '--surface'], ['--nav-label', '--sidebar'], ['--forest', '--surface'], ['--primary-foreground', '--primary'], ['--primary-foreground', '--primary-hover'], ['--success', '--success-surface'], ['--warning', '--warning-surface'], ['--danger', '--danger-surface'], ['--pink-foreground', '--blush'], ['--destructive-foreground', '--destructive']];
    for (const [mode, palette] of [['light', light], ['dark', dark]]) for (const [foreground, background] of pairs) {
      const first = luminance(colour(palette, foreground)); const second = luminance(colour(palette, background));
      const contrast = (Math.max(first, second) + .05) / (Math.min(first, second) + .05);
      assert.ok(contrast >= 4.5, `${mode}: ${foreground} on ${background} has contrast ${contrast.toFixed(2)}`);
    }
  });
}
