import { parseRoleArgs } from './role-args';

describe('parseRoleArgs', () => {
  it('reads the email (normalised) and the role', () => {
    expect(
      parseRoleArgs(['--email', ' Ed@Example.TEST ', '--role', 'editor']),
    ).toEqual({
      email: 'ed@example.test',
      role: 'editor',
    });
  });

  it('refuses a missing or malformed email', () => {
    expect(() => parseRoleArgs(['--role', 'editor'])).toThrow(/Usage/);
    expect(() =>
      parseRoleArgs(['--email', 'nobody', '--role', 'editor']),
    ).toThrow(/Usage/);
  });

  it('refuses an unknown role', () => {
    expect(() =>
      parseRoleArgs(['--email', 'a@b.test', '--role', 'admin']),
    ).toThrow(/reader, editor/);
  });
});
