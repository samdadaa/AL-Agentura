// Design tokens, contrast and motion rules (CA-01, CA-02, CA-04).
import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './dom.mjs';

const css = read('{{STYLES}}/workspace.css');
const block = selector => {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, selector);
  return css.slice(start, css.indexOf('}', start));
};
const tokens = selector => Object.fromEntries([...block(selector).matchAll(/(--[a-z-]+):\s*(#[0-9a-f]{6})/gi)].map(match => [match[1], match[2]]));
const light = tokens('.ala-shell');
const dark = { ...light, ...tokens('.ala-shell[data-theme="dark"]') };
const luminance = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255)
  .map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
  .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test('Every used token exists and dark mode overrides all colours', () => {
  for (const [, name] of css.matchAll(/var\((--[a-z-]+)\)/g)) assert.ok(light[name], name);
  assert.deepEqual(Object.keys(tokens('.ala-shell[data-theme="dark"]')).sort(), Object.keys(light).sort());
});

test('Text contrast is at least 4.5:1 in both themes', () => {
  for (const [name, theme] of [['light', light], ['dark', dark]]) {
    for (const [fg, bg] of [['--fg', '--bg'], ['--muted', '--bg'], ['--error', '--bg'], ['--fg', '--hover']]) {
      assert.ok(contrast(theme[fg], theme[bg]) >= 4.5, `${name} ${fg} on ${bg}: ${contrast(theme[fg], theme[bg]).toFixed(2)}`);
    }
  }
});

test('No gradients, no external resources, visible focus and reduced motion', () => {
  assert.doesNotMatch(css, /gradient\(|url\(\s*['"]?https?:|@import/i);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion/);
});
