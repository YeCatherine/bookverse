import { readCookie, sessionCookie } from './cookies';

describe('readCookie', () => {
  it('finds one cookie among several', () => {
    expect(
      readCookie('a=1; bookverse_session=tok%2Fen; b=2', 'bookverse_session'),
    ).toBe('tok/en');
  });

  it('does not match a cookie whose name only ends with the name', () => {
    expect(
      readCookie('xbookverse_session=evil', 'bookverse_session'),
    ).toBeUndefined();
  });

  it('answers undefined for no header, no match or a malformed value', () => {
    expect(readCookie(undefined, 'a')).toBeUndefined();
    expect(readCookie('b=1', 'a')).toBeUndefined();
    expect(readCookie('a=%E0%A4%A', 'a')).toBeUndefined();
  });
});

describe('sessionCookie', () => {
  it('is httpOnly, SameSite=Lax and scoped to the whole site', () => {
    expect(sessionCookie('s', 'v', { secure: false, maxAgeSeconds: 60 })).toBe(
      's=v; Path=/; HttpOnly; SameSite=Lax; Max-Age=60',
    );
  });

  it('adds Secure when asked', () => {
    expect(sessionCookie('s', 'v', { secure: true, maxAgeSeconds: 0 })).toBe(
      's=v; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure',
    );
  });
});
