import assert from 'node:assert/strict';
import test from 'node:test';
import { BOOKS } from '../lib/books/registry';
import { BOOK_ADAPTER_LOADERS, loadBookAdapter } from '../lib/books/loadAdapter';

test('every configured book has a lazy adapter loader', async () => {
  for (const id of Object.keys(BOOKS)) {
    assert.ok(BOOK_ADAPTER_LOADERS[id], `missing loader for ${id}`);
    const adapter = await loadBookAdapter(id);
    assert.ok(adapter, `missing adapter for ${id}`);
  }
  assert.equal(await loadBookAdapter('no-such-book'), undefined);
});
