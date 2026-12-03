import { expect, it } from 'vitest';
import { parseCookie, stringifySetCookie } from 'cookie';

// SvelteKit 3 uses cookie 2 (no override needed any more). Check the valid round trip and the
// injection rejection the framework relies on.
it('round trips a valid encoded cookie with SvelteKit-style options', () => {
  const header = stringifySetCookie({ name: 'session', value: 'a b', path: '/', httpOnly: true, secure: true, sameSite: 'lax', maxAge: 60 });
  expect(header).toBe('session=a%20b; Max-Age=60; Path=/; HttpOnly; Secure; SameSite=Lax');
  expect(parseCookie('session=a%20b').session).toBe('a b');
});

it('rejects cookie field injection through names, paths, and domains', () => {
  expect(() => stringifySetCookie({ name: 'session; injected', value: 'value' })).toThrow();
  expect(() => stringifySetCookie({ name: 'session', value: 'value', path: '/; HttpOnly' })).toThrow();
  expect(() => stringifySetCookie({ name: 'session', value: 'value', domain: 'example.com\r\nInjected: true' })).toThrow();
});
