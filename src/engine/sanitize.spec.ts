import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeForJSX, sanitizeDeep } from './sanitize.js';

test('sanitizeForJSX strips control characters', () => {
  assert.equal(sanitizeForJSX('hello\x00world\x1F'), 'helloworld');
});

test('sanitizeForJSX strips zero-width characters', () => {
  assert.equal(sanitizeForJSX('a\u200Bb\u200Fc\uFEFF'), 'abc');
});

test('sanitizeForJSX strips {{ and }}', () => {
  assert.equal(sanitizeForJSX('Hello {{name}} world}}'), 'Hello name world');
});

test('sanitizeForJSX keeps Unicode letters and numbers', () => {
  assert.equal(sanitizeForJSX('Héllo Wörld 日本語 42'), 'Héllo Wörld 日本語 42');
});

test('sanitizeDeep recursively sanitizes strings in objects', () => {
  const input = {
    name: 'test\x00',
    nested: {
      value: '{{bad}}',
      num: 42,
    },
    list: ['a\u200B', 'b'],
  };
  const result = sanitizeDeep(input);
  assert.equal(result.name, 'test');
  assert.equal(result.nested.value, 'bad');
  assert.equal(result.nested.num, 42);
  assert.deepEqual(result.list, ['a', 'b']);
});

test('sanitizeDeep handles null and primitives', () => {
  assert.equal(sanitizeDeep(null), null);
  assert.equal(sanitizeDeep(42), 42);
  assert.equal(sanitizeDeep(true), true);
  assert.equal(sanitizeDeep('clean'), 'clean');
});

test('sanitizeDeep respects maxDepth guard', () => {
  const input = {
    level1: {
      level2: {
        level3: {
          unsafe: '{{deep}}',
        },
      },
    },
  };

  const result = sanitizeDeep(input, 2);
  // level3 is beyond maxDepth, so it should remain untouched
  assert.equal(result.level1.level2.level3.unsafe, '{{deep}}');

  const fullySanitized = sanitizeDeep(input, 8);
  assert.equal(fullySanitized.level1.level2.level3.unsafe, 'deep');
});
