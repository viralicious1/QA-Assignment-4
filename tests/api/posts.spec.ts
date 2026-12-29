import { expect, test } from '@playwright/test';
import { post, posts, send } from './client';

const draft = { title: 'Playwright QA', body: 'Synthetic test', userId: 1 };

test('A01 Read one post with the expected field types and identity', async ({ request }) => {
  const { body } = await send(request, '/posts/1', 200);
  expect(post(body)).toMatchObject({ id: 1, userId: 1 });
});

test('A02 Filter by author without leaking another author’s rows', async ({ request }) => {
  const { body } = await send(request, '/posts?userId=2', 200);
  for (const item of posts(body, 10)) expect(item.userId).toBe(2);
});

test('A03 Adjacent pages have distinct ordered IDs and consistent metadata', async ({ request }) => {
  const first = await send(request, '/posts?_page=1&_limit=5', 200);
  const next = await send(request, '/posts?_page=2&_limit=5', 200);
  expect(first.headers['x-total-count']).toBe('100');
  expect(next.headers['x-total-count']).toBe(first.headers['x-total-count']);
  expect(first.headers.link).toMatch(/<[^>]*[?&]_page=2(?:&[^>]*)?>;\s*rel="next"/);
  const rows = [...posts(first.body, 5), ...posts(next.body, 5)];
  expect(rows.map(item => item.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('A04 Unknown post yields 404 and an empty object', async ({ request }) => {
  const { body } = await send(request, '/posts/999999', 404);
  expect(body).toEqual({});
});

test('A05 Unknown author yields a successful empty collection', async ({ request }) => {
  const { body } = await send(request, '/posts?userId=999999', 200);
  expect(body).toEqual([]);
});

test('A06 Create echoes the payload and assigns the next demo ID', async ({ request }) => {
  const { body } = await send(request, '/posts', 201, 'POST', draft);
  expect(post(body)).toEqual({ ...draft, id: 101 });
});

test('A07 Replace all writable fields while preserving the path ID', async ({ request }) => {
  const replacement = { id: 1, title: 'Revised title', body: 'Replacement text', userId: 2 };
  const { body } = await send(request, '/posts/1', 200, 'PUT', replacement);
  expect(post(body)).toEqual(replacement);
});

test('A08 Partial update preserves every untouched field', async ({ request }) => {
  const before = post((await send(request, '/posts/1', 200)).body);
  const changes = { title: 'QA patch only' };
  expect(before.title).not.toBe(changes.title);
  const { body } = await send(request, '/posts/1', 200, 'PATCH', changes);
  expect(post(body)).toEqual({ ...before, ...changes });
});

test('A09 A simulated delete acknowledges the request and leaves the fixture readable', async ({ request }) => {
  const result = await send(request, '/posts/1', 200, 'DELETE');
  expect(result.body).toEqual({});
  const { body } = await send(request, '/posts/1', 200);
  expect(post(body)).toMatchObject({ id: 1, userId: 1 });
});

test('A10 Quota headers expose a valid remaining count without forcing a 429', async ({ request }) => {
  const { headers, body } = await send(request, '/posts/1', 200);
  expect(post(body).id).toBe(1);
  for (const key of ['x-ratelimit-limit', 'x-ratelimit-remaining', 'x-ratelimit-reset']) {
    expect(headers[key], key).toMatch(/^\d+$/);
  }
  const limit = Number(headers['x-ratelimit-limit']);
  expect(limit).toBeGreaterThan(0);
  expect(Number(headers['x-ratelimit-remaining'])).toBeLessThanOrEqual(limit);
  expect(Number(headers['x-ratelimit-reset'])).toBeGreaterThan(0);
});
