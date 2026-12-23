import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const fixturesPath = new URL('./gate-fixtures.json', import.meta.url);
const fixtures = JSON.parse(fs.readFileSync(fixturesPath, 'utf8'));

export const HARNESS_CODE_GATE_FIXTURES = fixtures.HARNESS_CODE_GATE_FIXTURES;
export const HARNESS_CLEAN_FIXTURES = fixtures.HARNESS_CLEAN_FIXTURES;
export const INLINE_GATE_FIXTURES = fixtures.INLINE_GATE_FIXTURES;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { test } = await import('node:test');

  test('HARNESS_CODE_GATE_FIXTURES contains all 25 named non-empty payloads', () => {
    const names = Object.keys(HARNESS_CODE_GATE_FIXTURES);
    assert.equal(names.length, 25);
    assert.ok(names.every(name => typeof HARNESS_CODE_GATE_FIXTURES[name] === 'string' && HARNESS_CODE_GATE_FIXTURES[name].length > 0));
  });

  test('HARNESS_CLEAN_FIXTURES references 9 clean payloads inside HARNESS_CODE_GATE_FIXTURES', () => {
    assert.equal(HARNESS_CLEAN_FIXTURES.length, 9);
    assert.ok(HARNESS_CLEAN_FIXTURES.every(name => Object.hasOwn(HARNESS_CODE_GATE_FIXTURES, name)));
  });

  test('INLINE_GATE_FIXTURES exposes the extracted inline negative snippets and regression cases', () => {
    const expectedStringKeys = [
      'badSqliWrite',
      'tsIgnoreSnippet',
      'resEndErrStack',
      'tsIgnoreComment',
      'dateRolloverSnippet',
      'testSecretSnippet',
      'expressHelperSnippet',
    ];
    assert.ok(expectedStringKeys.every(key => typeof INLINE_GATE_FIXTURES[key] === 'string' && INLINE_GATE_FIXTURES[key].length > 0));
    assert.ok(Array.isArray(INLINE_GATE_FIXTURES.regressionCases));
    assert.equal(INLINE_GATE_FIXTURES.regressionCases.length, 10);
  });
}
