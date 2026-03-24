import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHelpers, renderTemplate } from './template-engine.js';

const baseContext = {
  projectSlug: 'acme-app',
  projectName: 'Acme App',
  projectDescription: 'Acme project',
  enabledModules: ['core', 'db-postgres', 'billing-stripe'],
  versions: { next: '15.3.1' },
  year: 2026,
  timestamps: { generated: '2026-03-23T00:00:00.000Z' },
};

registerHelpers();

test('template-engine: ifModule returns truthy branch for enabled module', () => {
  const out = renderTemplate(
    '{{#ifModule "billing-stripe"}}yes{{else}}no{{/ifModule}}',
    baseContext
  );
  assert.equal(out, 'yes');
});

test('template-engine: ifModule returns inverse branch for missing module', () => {
  const out = renderTemplate('{{#ifModule "devops-docker"}}yes{{else}}no{{/ifModule}}', baseContext);
  assert.equal(out, 'no');
});

test('template-engine: camelCase helper', () => {
  assert.equal(renderTemplate('{{camelCase "my-string"}}', baseContext), 'myString');
  assert.equal(renderTemplate('{{camelCase "My_String"}}', baseContext), 'myString');
});

test('template-engine: pascalCase helper', () => {
  assert.equal(renderTemplate('{{pascalCase "my-string"}}', baseContext), 'MyString');
});

test('template-engine: kebabCase helper', () => {
  assert.equal(renderTemplate('{{kebabCase "myString"}}', baseContext), 'my-string');
  assert.equal(renderTemplate('{{kebabCase "my string_name"}}', baseContext), 'my-string-name');
});

test('template-engine: json helper stringifies with spacing', () => {
  const out = renderTemplate('{{json versions}}', baseContext);
  assert.match(out, /\{\n  "next": "15\.3\.1"\n\}/);
});

test('template-engine: eq helper via if expression', () => {
  const equalOut = renderTemplate('{{#if (eq projectSlug "acme-app")}}yes{{else}}no{{/if}}', baseContext);
  const notEqualOut = renderTemplate('{{#if (eq projectSlug "other")}}yes{{else}}no{{/if}}', baseContext);
  assert.equal(equalOut, 'yes');
  assert.equal(notEqualOut, 'no');
});

test('template-engine: pluralize helper', () => {
  assert.equal(renderTemplate('{{pluralize "city"}}', baseContext), 'cities');
});

test('template-engine: lowercase helper', () => {
  assert.equal(renderTemplate('{{lowercase "MyString"}}', baseContext), 'mystring');
});

test('template-engine: renderTemplate interpolates context values', () => {
  const out = renderTemplate('Welcome to {{projectName}}', baseContext);
  assert.equal(out, 'Welcome to Acme App');
});

test('template-engine: renderTemplate uses noEscape mode', () => {
  const out = renderTemplate('{{projectDescription}}', {
    ...baseContext,
    projectDescription: 'A <b>bold</b> move',
  });
  assert.equal(out, 'A <b>bold</b> move');
});
