import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sortReadings } from '../src/main/resources/static/js/pages/readings.js';
import { assertLibrary } from '../src/main/resources/static/js/validation.js';

const seed = JSON.parse(await readFile(new URL('../src/main/resources/seed.json', import.meta.url)));

test('official seed has complete reference integrity and remains unchanged', async () => {
  assert.equal(assertLibrary(seed), seed);
  assert.equal(seed.books.length, 143);
  assert.equal(seed.themes.length, 135);
  const original = await readFile(new URL('../materiais/seed.json', import.meta.url));
  assert.deepEqual(await readFile(new URL('../src/main/resources/seed.json', import.meta.url)), original);
});
test('invalid references and duplicate IDs are rejected before use', () => {
  const bad = structuredClone(seed); bad.readings[0].bookId = 99999;
  assert.throws(() => assertLibrary(bad), {status: 400});
  const duplicate = structuredClone(seed); duplicate.books[1].id = duplicate.books[0].id;
  assert.throws(() => assertLibrary(duplicate), {status: 400});
});
test('default history sorts newest first, missing last and ties by ID', () => {
  const rows = [{id: 4, yearRead: null}, {id: 3, yearRead: 2025}, {id: 2, yearRead: 2026}, {id: 1, yearRead: 2026}];
  assert.deepEqual(sortReadings(rows).map(r => r.id), [1, 2, 3, 4]);
  assert.deepEqual(sortReadings(rows, 'yearRead', 'asc').map(r => r.id), [3, 1, 2, 4]);
  assert.deepEqual(rows.map(r => r.id), [4, 3, 2, 1]);
});
test('text sorting ignores case and keeps blanks last in either direction', () => {
  const rows = [{id: 1, title: ''}, {id: 2, title: 'alpha'}, {id: 3, title: 'Beta'}, {id: 4, title: null}];
  assert.deepEqual(sortReadings(rows, 'title', 'asc').map(r => r.id), [2, 3, 1, 4]);
  assert.deepEqual(sortReadings(rows, 'title', 'desc').map(r => r.id), [3, 2, 1, 4]);
});
