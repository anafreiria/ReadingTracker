// Pure domain rules in validation.js: the same rules the server checks (FR-06). The browser
// runs them only to plan status transitions and to check library data received from the API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  validateLibrary, validateAuthor, validateBook, validateReading, validateTheme, prepareReadingTransition,
} from '../src/main/resources/static/js/validation.js';

const seed = JSON.parse(await readFile(new URL('../src/main/resources/seed.json', import.meta.url)));
const fieldError = field => error => error.status === 400 && error.errors.some(item => item.field === field);
const createReading = overrides => ({bookId: seed.books[0].id, status: 'Read', yearRead: 2026, grade: 0, ...overrides});

test('all official records satisfy domain rules', () => assert.equal(validateLibrary(seed), seed));
test('author dates must be real, nonfuture at birth and strictly ordered', () => {
  for (const birthDate of ['2025-02-29', '2024-13-01', '0000-01-01', '2026-02-30', 'tomorrow']) {
    assert.throws(() => validateAuthor({name: 'New', birthDate}, seed), fieldError('birthDate'));
  }
  assert.throws(() => validateAuthor({name: 'New', birthDate: '2026-01-02'}, seed, {today: '2026-01-01'}), fieldError('birthDate'));
  assert.throws(() => validateAuthor({name: 'New', birthDate: '2000-01-01', deathDate: '2000-01-01'}, seed), fieldError('deathDate'));
  assert.equal(validateAuthor({name: 'New', birthDate: '2024-02-29'}, seed).birthDate, '2024-02-29');
  assert.equal(validateAuthor({name: 'New', deathDate: '2000-01-01'}, seed).birthDate, null);
});
test('author names and theme names are trimmed and unique without case sensitivity', () => {
  assert.throws(() => validateAuthor({name: ` ${seed.authors[0].name.toUpperCase()} `}, seed), {status: 409, errors: []});
  assert.throws(() => validateTheme({name: ` ${seed.themes[0].name.toUpperCase()} `}, seed), {status: 409, errors: []});
  assert.equal(validateAuthor({...seed.authors[0], name: ` ${seed.authors[0].name} `}, seed).name, seed.authors[0].name);
  assert.equal(validateTheme({name: '  New theme  '}, seed).name, 'New theme');
  assert.throws(() => validateAuthor({name: '  '}, seed), fieldError('name'));
});
test('book can contain only a title; IDs and years remain numeric', () => {
  const book = validateBook({title: '  Minimal  '}, seed);
  assert.deepEqual(book, {title: 'Minimal', authorIds: [], publicationYear: null, form: null, mode: null, content: null, themeIds: []});
  assert.equal(validateBook({title: 'Ancient', publicationYear: -429}, seed).publicationYear, -429);
  for (const publicationYear of [0, 9999, 1.5, '2020', NaN, Infinity]) {
    assert.throws(() => validateBook({title: 'Invalid year', publicationYear}, seed), fieldError('publicationYear'));
  }
});
test('foreign IDs, duplicate selections and uncontrolled values are rejected', () => {
  assert.throws(() => validateAuthor({name: 'New', countryId: 99999}, seed), fieldError('countryId'));
  assert.throws(() => validateAuthor({name: 9}, seed), fieldError('name'));
  for (const input of [null, [], 'bad']) assert.throws(() => validateBook(input, seed), {status: 400});
  for (const [field, value] of [['authorIds', [9999]], ['authorIds', [1, 1]], ['themeIds', [1, 1]], ['themeIds', ['1']], ['form', 'Romance'], ['mode', 'Prosa'], ['content', 'Ficção']]) {
    assert.throws(() => validateBook({title: 'Invalid', [field]: value}, seed), fieldError(field));
  }
});
test('reading status, dates, grade and priority enforce allowed combinations', () => {
  assert.throws(() => validateReading(createReading({yearRead: null}), seed), fieldError('yearRead'));
  for (const yearRead of [9999, 1900, 2024.5, '2026']) {
    assert.throws(() => validateReading(createReading({bookId: seed.books.find(b => b.publicationYear === 2021).id, yearRead}), seed), fieldError('yearRead'));
  }
  for (const grade of [-0.5, 10.5, 7.1, '7', NaN, Infinity]) {
    assert.throws(() => validateReading(createReading({grade}), seed), fieldError('grade'));
  }
  assert.equal(validateReading(createReading({grade: 10}), seed).grade, 10);
  assert.equal(validateReading(createReading({status: 'Abandoned', yearRead: null}), seed).grade, 0);
  for (const status of ['Want to read', 'Reading', 'Paused']) {
    assert.throws(() => validateReading(createReading({status}), seed), fieldError('yearRead'));
    assert.throws(() => validateReading(createReading({status, yearRead: null}), seed), fieldError('grade'));
  }
  assert.throws(() => validateReading(createReading({priority: 'High'}), seed), fieldError('priority'));
  assert.throws(() => validateReading(createReading({bookId: 99999}), seed), fieldError('bookId'));
  assert.throws(() => validateReading(createReading({status: 'Unknown'}), seed), fieldError('status'));
});
test('transition planning is pure, handles zero grade and preserves notes', () => {
  const original = createReading({notes: 'Keep', recommendedBy: 'A friend'});
  const result = prepareReadingTransition(original, 'Paused');
  assert.deepEqual(result.clearedFields, ['yearRead', 'grade']);
  assert.equal(result.reading.grade, null); assert.equal(result.reading.notes, 'Keep');
  assert.equal(original.grade, 0); assert.equal(result.reading.recommendedBy, 'A friend');
  const wishlist = prepareReadingTransition({status: 'Want to read', priority: 'High', notes: 'Keep'}, 'Reading');
  assert.equal(wishlist.reading.priority, null); assert.equal(wishlist.reading.notes, 'Keep');
  assert.deepEqual(wishlist.clearedFields, []);
});
