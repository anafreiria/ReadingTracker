// store.js talks only to the REST API. A fake fetch records every request and answers like the
// server, so these tests check the HTTP contract (method, URL, body) and the error handling.
// The server rules themselves are covered by the Java tests and by the browser tests.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as store from '../src/main/resources/static/js/store.js';
import { StoreError } from '../src/main/resources/static/js/validation.js';
import { TEXT } from '../src/main/resources/static/js/strings.js';

const seed = JSON.parse(await readFile(new URL('../src/main/resources/seed.json', import.meta.url)));
let calls, routes;

const json = (status, body) => ({ok: status >= 200 && status < 300, status, json: async () => structuredClone(body)});
const noContent = () => ({ok: true, status: 204, json: async () => { throw new SyntaxError('empty'); }});
const apiError = (status, message, errors = []) => json(status, {status, message, errors});
const route = (method, url, answer) => routes.set(`${method} ${url}`, answer);

beforeEach(() => {
  calls = [];
  routes = new Map();
  for (const name of ['countries', 'authors', 'themes', 'books', 'readings']) route('GET', `/api/${name}`, () => json(200, seed[name]));
  globalThis.fetch = async (url, options = {}) => {
    const method = options.method ?? 'GET';
    calls.push({method, url, body: options.body === undefined ? undefined : JSON.parse(options.body), headers: options.headers});
    const answer = routes.get(`${method} ${url}`);
    if (!answer) throw new Error(`Unexpected ${method} ${url}`);
    return answer();
  };
});
const writes = () => calls.filter(call => call.method !== 'GET');

test('library loads the five collections in parallel from relative API URLs', async () => {
  const library = await store.getLibrary();
  assert.deepEqual(calls.map(call => call.url).sort(), ['/api/authors', '/api/books', '/api/countries', '/api/readings', '/api/themes']);
  assert.equal(library.books.length, 143);
  assert.equal(library.readings.length, 143);
  assert.equal(library.themes.length, 135);
});

test('library with broken references is rejected instead of rendered', async () => {
  const readings = structuredClone(seed.readings); readings[0].bookId = 99999;
  route('GET', '/api/readings', () => json(200, readings));
  await assert.rejects(store.getLibrary(), {status: 400, message: TEXT.invalidData});
});

test('single records and book history come from their own endpoints', async () => {
  route('GET', '/api/books/7', () => json(200, seed.books[6]));
  route('GET', '/api/books/7/readings', () => json(200, [seed.readings[6]]));
  route('GET', '/api/readings/9', () => apiError(404, 'Record not found.'));
  assert.equal((await store.getBook(7)).title, seed.books[6].title);
  assert.equal((await store.getBookReadings(7)).length, 1);
  await assert.rejects(store.getReading(9), {status: 404, message: 'Record not found.'});
});

test('invalid IDs fail on the client without calling the API', async () => {
  for (const id of [0, -1, 1.5, '3', undefined, null]) {
    await assert.rejects(store.getAuthor(id), error => error.status === 400 && error.errors[0].field === 'id');
    await assert.rejects(store.deleteReading(id), {status: 400});
  }
  assert.equal(calls.length, 0);
});

test('new author is POSTed; server field errors reach the form unchanged', async () => {
  const errors = [{field: 'name', message: 'This field is required.'}, {field: 'birthDate', message: 'Birth date cannot be in the future.'}];
  route('POST', '/api/authors', () => apiError(400, 'Validation failed', errors));
  const error = await store.saveAuthor({name: '', birthDate: '2999-01-01'}).catch(failure => failure);
  assert.ok(error instanceof StoreError);
  assert.deepEqual(error.toJSON(), {status: 400, message: 'Validation failed', errors});
  assert.deepEqual(calls[0].body, {name: '', birthDate: '2999-01-01'});
  assert.equal(calls[0].headers['Content-Type'], 'application/json');
});

test('duplicate author keeps the 409 message the author form matches', async () => {
  route('POST', '/api/authors', () => apiError(409, TEXT.validation.duplicateAuthor));
  await assert.rejects(store.saveAuthor({name: 'fyodor dostoevsky'}),
    error => error.status === 409 && error.message === TEXT.validation.duplicateAuthor && error.errors.length === 0);
});

test('edit reads the current record and PUTs the whole record with the changes applied', async () => {
  const author = {id: 4, name: 'Old', countryId: 2, birthDate: '1821-11-11', deathDate: null};
  route('GET', '/api/authors/4', () => json(200, author));
  route('PUT', '/api/authors/4', () => json(200, {...author, name: 'New'}));
  const saved = await store.saveAuthor({id: 4, name: 'New'});
  assert.equal(saved.name, 'New');
  assert.deepEqual(writes(), [{method: 'PUT', url: '/api/authors/4', body: {...author, name: 'New'},
    headers: {Accept: 'application/json', 'Content-Type': 'application/json'}}]);
});

test('book with first reading is one POST; the created reading is returned with it', async () => {
  const book = {id: 200, title: 'Rites of Passage', authorIds: [64], publicationYear: null, form: null, mode: null, content: null, themeIds: []};
  const reading = {id: 300, bookId: 200, status: 'Want to read', yearRead: null, grade: null, recommendedBy: 'Teco', priority: 'High', notes: null};
  route('POST', '/api/books', () => json(201, book));
  route('GET', '/api/books/200/readings', () => json(200, [reading]));
  const firstReading = {status: 'Want to read', priority: 'High', recommendedBy: 'Teco', yearRead: null, grade: null, notes: null};
  const result = await store.saveBookWithReading({title: 'Rites of Passage', authorIds: [64], themeIds: []}, firstReading);
  assert.deepEqual(result, {book, reading});
  assert.equal(writes().length, 1);
  assert.deepEqual(writes()[0].body.firstReading, firstReading);
});

test('book without first reading sends firstReading null and returns reading null', async () => {
  route('POST', '/api/books', () => json(201, {id: 201, title: 'Only title', authorIds: [], themeIds: []}));
  const result = await store.saveBookWithReading({title: 'Only title'});
  assert.equal(result.reading, null);
  assert.equal(writes()[0].body.firstReading, null);
  assert.equal(calls.length, 1);
});

test('create-only operations reject an ID before calling the API', async () => {
  await assert.rejects(store.saveTheme({id: 1, name: 'x'}), error => error.errors[0].message === TEXT.validation.createOnly);
  await assert.rejects(store.saveBookWithReading({id: 1, title: 'x'}), {status: 400});
  await assert.rejects(store.saveBookWithReading({title: 'x'}, {id: 2, status: 'Read'}), {status: 400});
  assert.equal(calls.length, 0);
});

test('new reading is POSTed to its book; missing book is a field error', async () => {
  route('POST', '/api/books/5/readings', () => json(201, {id: 900, bookId: 5, status: 'Reading'}));
  assert.equal((await store.saveReading({bookId: 5, status: 'Reading'})).id, 900);
  assert.equal(writes()[0].url, '/api/books/5/readings');
  await assert.rejects(store.saveReading({status: 'Reading'}), error => error.errors[0].field === 'bookId');
  await assert.rejects(store.saveReading({bookId: 'x', status: 'Reading'}), error => error.errors[0].field === 'bookId');
});

test('status change that clears year or grade needs confirmation and then PUTs the cleared record', async () => {
  const saved = {id: 8, bookId: 3, status: 'Read', yearRead: 2020, grade: 9, recommendedBy: 'A friend', priority: null, notes: 'Keep'};
  route('GET', '/api/readings/8', () => json(200, saved));
  route('PUT', '/api/readings/8', () => json(200, {}));
  // Caller already removed the values: the saved record still has them, so confirmation is required
  await assert.rejects(store.saveReading({id: 8, status: 'Paused', yearRead: null, grade: null}),
    {status: 409, message: TEXT.validation.confirmClear});
  assert.equal(writes().length, 0);
  await store.saveReading({id: 8, status: 'Paused'}, {confirmFieldClear: true});
  assert.deepEqual(writes()[0].body, {...saved, status: 'Paused', yearRead: null, grade: null});
});

test('status-only edit keeps notes and recommendation and drops a wishlist priority', async () => {
  const saved = {id: 9, bookId: 3, status: 'Want to read', yearRead: null, grade: null, recommendedBy: 'Teco', priority: 'High', notes: 'Keep'};
  route('GET', '/api/readings/9', () => json(200, saved));
  route('PUT', '/api/readings/9', () => json(200, {}));
  await store.saveReading({id: 9, status: 'Reading'});
  assert.deepEqual(writes()[0].body, {...saved, status: 'Reading', priority: null});
});

test('deletes answer 204; deleting a book reports how many readings went with it', async () => {
  route('GET', '/api/books/3/readings', () => json(200, [{id: 1}, {id: 2}]));
  route('DELETE', '/api/books/3', noContent);
  route('DELETE', '/api/readings/4', noContent);
  route('DELETE', '/api/authors/5', () => apiError(409, TEXT.validation.linkedAuthor(['The Idiot'])));
  assert.deepEqual(await store.deleteBook(3), {deletedReadings: 2});
  assert.equal(await store.deleteReading(4), undefined);
  await assert.rejects(store.deleteAuthor(5), {status: 409, message: 'Author is linked to 1 book(s): The Idiot'});
});

test('reset POSTs to the API and returns the reloaded library', async () => {
  route('POST', '/api/reset', noContent);
  const library = await store.resetData();
  assert.equal(writes()[0].url, '/api/reset');
  assert.equal(library.authors.length, 101);
});

test('network failure and non-JSON errors become a readable 500/status error', async () => {
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(store.getBooks(), {status: 500, message: TEXT.serverError});
  globalThis.fetch = async () => ({ok: false, status: 502, json: async () => { throw new SyntaxError('html'); }});
  await assert.rejects(store.getBooks(), {status: 502, message: TEXT.serverError});
});

test('the store never touches browser storage', async () => {
  const source = await readFile(new URL('../src/main/resources/static/js/store.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /localStorage|sessionStorage|indexedDB/);
});
