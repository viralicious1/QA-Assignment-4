import { expect, type APIRequestContext } from '@playwright/test';
import { setTimeout as pause } from 'node:timers/promises';

interface Post {
  id: number;
  userId: number;
  title: string;
  body: string;
}

type RequestOptions =
  | { method?: 'GET' | 'DELETE' }
  | { method: 'POST'; data: Omit<Post, 'id'> }
  | { method: 'PUT'; data: Post }
  | { method: 'PATCH'; data: Partial<Omit<Post, 'id'>> };

// Space request starts in the serial API worker to limit traffic to the public demo.
const REQUEST_INTERVAL_MS = 1050;
let nextAllowedRequestTime = 0;

export async function requestJson(
  request: APIRequestContext,
  path: string,
  expectedStatus: number,
  options: RequestOptions = {},
) {
  const delayMs = nextAllowedRequestTime - Date.now();
  if (delayMs > 0) await pause(delayMs);
  nextAllowedRequestTime = Date.now() + REQUEST_INTERVAL_MS;
  const response = await request.fetch(path, { ...options, maxRedirects: 0, timeout: 20_000 });
  expect(response.status(), `${options.method ?? 'GET'} ${path}`).toBe(expectedStatus);
  const headers = response.headers();
  expect(headers['content-type']).toMatch(/^application\/json(?:\s*;|$)/i);
  const body: unknown = await response.json();
  return { headers, body };
}

export function parsePost(value: unknown): Post {
  expect(value).toStrictEqual({
    id: expect.any(Number),
    userId: expect.any(Number),
    title: expect.stringMatching(/\S/),
    body: expect.stringMatching(/\S/),
  });
  const post = value as Post;
  for (const identifier of [post.id, post.userId]) {
    expect(Number.isSafeInteger(identifier)).toBe(true);
    expect(identifier).toBeGreaterThan(0);
  }
  return post;
}

export function parsePostList(value: unknown, expectedCount: number): Post[] {
  expect(Array.isArray(value)).toBe(true);
  expect(value).toHaveLength(expectedCount);
  const posts = (value as unknown[]).map(parsePost);
  expect(new Set(posts.map((post) => post.id)).size).toBe(expectedCount);
  return posts;
}
