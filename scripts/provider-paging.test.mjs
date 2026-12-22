import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadProviderPage } from '../src/lib/providerPaging.ts';

const page = { content: [{ id: 51 }], totalPages: 3, totalElements: 101 };
test('later request pages preserve selected workspace and page size', async () => {
  const result = await loadProviderPage({ getMyRequests: async (...args) => { assert.deepEqual(args, [1, 50, 7]); return page; } }, 'requests', 1, 7);
  assert.deepEqual(result, { view: 'requests', page });
});
test('work-order pages use their own endpoint and global scope stays omitted', async () => {
  const result = await loadProviderPage({ getMyWorkOrders: async (...args) => { assert.deepEqual(args, [2, 50, undefined]); return page; } }, 'work-orders', 2);
  assert.equal(result.view, 'work-orders');
});
test('invalid workspace and page inputs never call the backend', async () => {
  await assert.rejects(loadProviderPage({}, 'requests', -1, 7), /Invalid provider page/);
  await assert.rejects(loadProviderPage({}, 'requests', 0, 0), /valid provider workspace/);
});
test('missing pagination metadata is reported instead of hiding later pages', async () => {
  await assert.rejects(loadProviderPage({ getMyRequests: async () => ({ content: [] }) }, 'requests', 0, 7), /response is incomplete/);
});
test('a failed provider query is propagated rather than shown as an empty list', async () => {
  await assert.rejects(loadProviderPage({ getMyRequests: async () => { throw new Error('Workspace denied'); } }, 'requests', 0, 7), /Workspace denied/);
});
