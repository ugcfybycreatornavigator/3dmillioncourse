import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const colors = Object.fromEntries(
  [...css.split('}')[0].matchAll(/--([\w-]+):\s*#([a-f0-9]{6}|[a-f0-9]{3});/gi)].map(
    ([, name, value]) => [name, value.length === 3 ? value.replace(/./g, '$&$&') : value],
  ),
);

function luminance(name) {
  assert.ok(colors[name], `Missing palette color --${name}`);
  const rgb = colors[name].match(/../g).map((byte) => parseInt(byte, 16) / 255);
  const [r, g, b] = rgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test('shared text and action colors keep at least 4.5:1 contrast', () => {
  for (const [background, foregrounds] of Object.entries({
    white: ['ink', 'body', 'muted', 'accent', 'action-hover', 'positive', 'negative', 'caution'],
    canvas: ['ink', 'body', 'muted', 'accent'],
    soft: ['ink', 'muted', 'action-hover'],
    charcoal: ['white', 'accent-on-dark'],
    'course-paper': ['course-ink', 'course-muted', 'course-gold-text'],
    'course-highlight': ['course-ink'],
    'course-ink': ['course-highlight', 'white'],
  })) {
    for (const foreground of foregrounds) {
      const a = luminance(background),
        b = luminance(foreground);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      assert.ok(ratio >= 4.5, foreground + ' on ' + background + ' measured ' + ratio.toFixed(2));
    }
  }
});
