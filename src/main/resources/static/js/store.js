import { TEXT } from './strings.js';
import { StoreError, assertLibrary, assertRecord, prepareReadingTransition } from './validation.js';

// Every read and write goes to the REST API served by Spring Boot (Delivery 2).
// No application data is kept in the browser: the server validates and stores everything.
const API = '/api';

// Sends JSON and turns any non-2xx answer into the API error format {status, message, errors}.
async function request(method, path, body) {
  const headers = {Accept: 'application/json'};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(`${API}${path}`, {method, headers, body: body === undefined ? undefined : JSON.stringify(body)});
  } catch {
    throw new StoreError(500, TEXT.serverError);
  }
  if (response.status === 204) return null;
  let data = null;
  try { data = await response.json(); } catch { /* Body is empty or not JSON. */ }
  if (!response.ok) {
    if (data && typeof data.message === 'string') {
      throw new StoreError(Number.isInteger(data.status) ? data.status : response.status, data.message,
        Array.isArray(data.errors) ? data.errors : []);
    }
    throw new StoreError(response.status, TEXT.serverError);
  }
  if (data === null) throw new StoreError(500, TEXT.serverError);
  return data;
}

function validId(id, field = 'id') {
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new StoreError(400, TEXT.validation.failed, [{field, message: TEXT.validation.id}]);
  }
}

function createOnly() {
  return new StoreError(400, TEXT.validation.failed, [{field: 'id', message: TEXT.validation.createOnly}]);
}

function copy(input) {
  assertRecord(input);
  try { return structuredClone(input); }
  catch { throw new StoreError(400, TEXT.validation.failed, [{field: 'record', message: TEXT.validation.record}]); }
}

// PUT replaces the whole record. Callers may send only the changed fields, so the current
// record is read first and the change is applied on top of it.
async function update(collection, value) {
  validId(value.id);
  const previous = await request('GET', `/${collection}/${value.id}`);
  return request('PUT', `/${collection}/${value.id}`, {...previous, ...value});
}

// Reads
export async function getLibrary() {
  const [countries, authors, themes, books, readings] = await Promise.all(
    ['countries', 'authors', 'themes', 'books', 'readings'].map(collection => request('GET', `/${collection}`)));
  return assertLibrary({countries, authors, themes, books, readings});
}
export async function getAuthors() { return request('GET', '/authors'); }
export async function getBooks() { return request('GET', '/books'); }
export async function getReadings() { return request('GET', '/readings'); }
export async function getThemes() { return request('GET', '/themes'); }
export async function getCountries() { return request('GET', '/countries'); }
export async function getAuthor(id) { validId(id); return request('GET', `/authors/${id}`); }
export async function getBook(id) { validId(id); return request('GET', `/books/${id}`); }
export async function getReading(id) { validId(id); return request('GET', `/readings/${id}`); }
export async function getBookReadings(bookId) { validId(bookId); return request('GET', `/books/${bookId}/readings`); }

// Writes
export async function saveAuthor(input) {
  const value = copy(input);
  return value.id === undefined ? request('POST', '/authors', value) : update('authors', value);
}

export async function saveBook(input) {
  const value = copy(input);
  return value.id === undefined ? request('POST', '/books', value) : update('books', value);
}

export async function saveTheme(input) {
  const value = copy(input);
  if (value.id !== undefined) throw createOnly();
  return request('POST', '/themes', value);
}

// The reading form asks before clearing year read or grade (FR-04) and passes confirmFieldClear.
// The store checks it again against the saved record, so no caller clears data by accident.
export async function saveReading(input, {confirmFieldClear = false} = {}) {
  const value = copy(input);
  if (value.id === undefined) {
    if (value.bookId === undefined || value.bookId === null) {
      throw new StoreError(400, TEXT.validation.failed, [{field: 'bookId', message: TEXT.validation.required}]);
    }
    validId(value.bookId, 'bookId');
    return request('POST', `/books/${value.bookId}/readings`, value);
  }
  validId(value.id);
  const previous = await request('GET', `/readings/${value.id}`);
  let candidate = {...previous, ...value};
  if (candidate.status !== previous.status) {
    const transition = prepareReadingTransition(candidate, candidate.status);
    const oldTransition = prepareReadingTransition(previous, candidate.status);
    if ((transition.clearedFields.length || oldTransition.clearedFields.length) && confirmFieldClear !== true) {
      throw new StoreError(409, TEXT.validation.confirmClear);
    }
    candidate = transition.reading;
  }
  return request('PUT', `/readings/${value.id}`, candidate);
}

// One Save creates the book and, optionally, its first reading in a single transaction (FR-03).
export async function saveBookWithReading(bookInput, readingInput = null) {
  const bookValue = copy(bookInput);
  const readingValue = readingInput === null ? null : copy(readingInput);
  if (bookValue.id !== undefined || readingValue?.id !== undefined) throw createOnly();
  const book = await request('POST', '/books', {...bookValue, firstReading: readingValue});
  if (readingValue === null) return {book, reading: null};
  const readings = await request('GET', `/books/${book.id}/readings`);
  return {book, reading: readings[0] ?? null};
}

// The server answers 409 with the linked titles when the author has books (FR-01).
export async function deleteAuthor(id) {
  validId(id);
  await request('DELETE', `/authors/${id}`);
}

// UI must confirm and display the current number of readings before calling.
export async function deleteBook(id) {
  validId(id);
  const readings = await request('GET', `/books/${id}/readings`);
  await request('DELETE', `/books/${id}`);
  return {deletedReadings: readings.length};
}

export async function deleteReading(id) {
  validId(id);
  await request('DELETE', `/readings/${id}`);
}

// Confirmation belongs to the UI. The server restores seed.json; IDs change after a reset.
export async function resetData() {
  await request('POST', '/reset');
  return getLibrary();
}
