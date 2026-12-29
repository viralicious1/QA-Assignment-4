import { expect, type APIRequestContext } from '@playwright/test';
import { setTimeout as pause } from 'node:timers/promises';

interface Post {
  id: number;
  userId: number;
  title: string;
  body: string;
}

// Throttle starts across this file's single worker, including multi-request cases.
// This is a courtesy to the public demo, independent of test synchronization.
let nextStart = 0;
export async function send(
  request: APIRequestContext,
  path: string,
  status: number,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'GET',
  data?: Partial<Post>
) {
  const delay = nextStart - Date.now();
  if (delay > 0) await pause(delay);
  nextStart = Date.now() + 1_050;
  const response = await request.fetch(path, { method, data, maxRedirects: 0, timeout: 20_000 });
  expect(response.status(), method + ' ' + path).toBe(status);
  expect(response.headers()['content-type']).toMatch(/^application\/json\b/i);
  const body: unknown = await response.json();
  return { headers: response.headers(), body };
}

export function post(value: unknown): Post {
  expect(value).toEqual({
    id: expect.any(Number), userId: expect.any(Number),
    title: expect.stringMatching(/\S/), body: expect.stringMatching(/\S/)
  });
  const item = value as Post;
  for (const n of [item.id, item.userId]) {
    expect(Number.isSafeInteger(n)).toBe(true);
    expect(n).toBeGreaterThan(0);
  }
  return item;
}

export function posts(value: unknown, count: number): Post[] {
  expect(Array.isArray(value)).toBe(true);
  expect(value).toHaveLength(count);
  const items = (value as unknown[]).map(post);
  expect(new Set(items.map(item => item.id)).size).toBe(count);
  return items;
}
