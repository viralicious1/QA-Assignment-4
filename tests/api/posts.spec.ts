import { expect, test } from '@playwright/test';
import { parsePost, parsePostList, requestJson } from '../../helpers/api/posts-api';

const newPostData = { title: 'Playwright QA', body: 'Synthetic test', userId: 1 };

test('A01 Read one post with the expected field types and identity', async ({ request }) => {
  const { body } = await requestJson(request, '/posts/1', 200);
  expect(parsePost(body)).toMatchObject({ id: 1, userId: 1 });
});

test('A02 Filter by author without leaking another author’s rows', async ({ request }) => {
  const { body } = await requestJson(request, '/posts?userId=2', 200);
  const authorPosts = parsePostList(body, 10);
  expect(authorPosts.every((post) => post.userId === 2)).toBe(true);
});

test('A03 Adjacent pages have distinct ordered IDs and consistent metadata', async ({
  request,
}) => {
  const firstPageResponse = await requestJson(request, '/posts?_page=1&_limit=5', 200);
  const secondPageResponse = await requestJson(request, '/posts?_page=2&_limit=5', 200);
  expect(firstPageResponse.headers['x-total-count']).toBe('100');
  expect(secondPageResponse.headers['x-total-count']).toBe(
    firstPageResponse.headers['x-total-count'],
  );
  expect(firstPageResponse.headers.link).toMatch(/<[^>]*[?&]_page=2(?:&[^>]*)?>;\s*rel="next"/);
  const combinedPosts = [
    ...parsePostList(firstPageResponse.body, 5),
    ...parsePostList(secondPageResponse.body, 5),
  ];
  expect(combinedPosts.map((post) => post.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('A04 Unknown post yields 404 and an empty object', async ({ request }) => {
  const { body } = await requestJson(request, '/posts/999999', 404);
  expect(body).toEqual({});
});

test('A05 Unknown author yields a successful empty collection', async ({ request }) => {
  const { body } = await requestJson(request, '/posts?userId=999999', 200);
  expect(body).toEqual([]);
});

test('A06 Create echoes the payload and assigns the next demo ID', async ({ request }) => {
  const { body } = await requestJson(request, '/posts', 201, { method: 'POST', data: newPostData });
  expect(parsePost(body)).toEqual({ ...newPostData, id: 101 });
});

test('A07 Replace all writable fields while preserving the path ID', async ({ request }) => {
  const replacementPost = { id: 1, title: 'Revised title', body: 'Replacement text', userId: 2 };
  const { body } = await requestJson(request, '/posts/1', 200, {
    method: 'PUT',
    data: replacementPost,
  });
  expect(parsePost(body)).toEqual(replacementPost);
});

test('A08 Partial update preserves every untouched field', async ({ request }) => {
  const initialResponse = await requestJson(request, '/posts/1', 200);
  const originalPost = parsePost(initialResponse.body);
  const postUpdates = { title: 'QA patch only' };
  expect(originalPost.title).not.toBe(postUpdates.title);
  const { body } = await requestJson(request, '/posts/1', 200, {
    method: 'PATCH',
    data: postUpdates,
  });
  expect(parsePost(body)).toEqual({ ...originalPost, ...postUpdates });
});

test('A09 A simulated delete acknowledges the request and leaves the fixture readable', async ({
  request,
}) => {
  const deleteResponse = await requestJson(request, '/posts/1', 200, { method: 'DELETE' });
  expect(deleteResponse.body).toEqual({});
  const { body } = await requestJson(request, '/posts/1', 200);
  expect(parsePost(body)).toMatchObject({ id: 1, userId: 1 });
});

test('A10 Quota headers expose a valid remaining count without forcing a 429', async ({
  request,
}) => {
  const { headers, body } = await requestJson(request, '/posts/1', 200);
  expect(parsePost(body).id).toBe(1);
  for (const key of ['x-ratelimit-limit', 'x-ratelimit-remaining', 'x-ratelimit-reset']) {
    expect(headers[key], key).toMatch(/^\d+$/);
  }
  const rateLimit = Number(headers['x-ratelimit-limit']);
  expect(rateLimit).toBeGreaterThan(0);
  expect(Number(headers['x-ratelimit-remaining'])).toBeLessThanOrEqual(rateLimit);
  expect(Number(headers['x-ratelimit-reset'])).toBeGreaterThan(0);
});
