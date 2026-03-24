import test from 'node:test';
import assert from 'node:assert/strict';
import { pluralize } from './pluralize.js';

test('pluralize: regular nouns add s', () => {
  assert.equal(pluralize('cat'), 'cats');
  assert.equal(pluralize('dog'), 'dogs');
  assert.equal(pluralize('book'), 'books');
});

test('pluralize: consonant+y becomes ies', () => {
  assert.equal(pluralize('city'), 'cities');
  assert.equal(pluralize('company'), 'companies');
  assert.equal(pluralize('Category'), 'Categories');
});

test('pluralize: vowel+y just adds s', () => {
  assert.equal(pluralize('key'), 'keys');
  assert.equal(pluralize('day'), 'days');
});

test('pluralize: sibilant endings (s/x/z/ch/sh) add es', () => {
  assert.equal(pluralize('bus'), 'buses');
  assert.equal(pluralize('box'), 'boxes');
  assert.equal(pluralize('buzz'), 'buzzes');
  assert.equal(pluralize('match'), 'matches');
  assert.equal(pluralize('wish'), 'wishes');
});

test('pluralize: f/fe endings become ves', () => {
  assert.equal(pluralize('leaf'), 'leaves');
  assert.equal(pluralize('knife'), 'knives');
  assert.equal(pluralize('wolf'), 'wolves');
  assert.equal(pluralize('wife'), 'wives');
});

test('pluralize: irregular nouns', () => {
  assert.equal(pluralize('person'), 'people');
  assert.equal(pluralize('child'), 'children');
  assert.equal(pluralize('man'), 'men');
  assert.equal(pluralize('woman'), 'women');
  assert.equal(pluralize('mouse'), 'mice');
});

test('pluralize: preserves initial capital for irregulars', () => {
  assert.equal(pluralize('Person'), 'People');
  assert.equal(pluralize('Child'), 'Children');
});

test('pluralize: handles empty string', () => {
  assert.equal(pluralize(''), '');
});
