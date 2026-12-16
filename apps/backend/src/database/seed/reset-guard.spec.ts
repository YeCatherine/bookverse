import { assertResetAllowed, resetRefusal } from './reset-guard';

describe('seed reset guard', () => {
  const allowed = {
    confirmed: true,
    host: '127.0.0.1',
    database: 'bookverse_test',
  };

  it.each([
    ['127.0.0.1', 'bookverse_test'],
    ['localhost', 'mydb'],
    ['::1', 'bookverse_dev'],
  ])('allows a confirmed reset of %s / %s', (host, database) => {
    expect(resetRefusal({ confirmed: true, host, database })).toBeNull();
  });

  it('refuses without confirmation', () => {
    expect(resetRefusal({ ...allowed, confirmed: false })).toBe(
      'Refusing to reset the database: it was not confirmed (pass --yes-reset). Nothing was changed.',
    );
  });

  it.each(['db', 'mysql.example.com', '10.0.0.5', '127.0.0.2', '', undefined])(
    'refuses a database server that is not local: %p',
    (host) => {
      expect(resetRefusal({ ...allowed, host })).toMatch(
        /MYSQL_HOST ".*" is not one of localhost, 127\.0\.0\.1, ::1/,
      );
    },
  );

  it.each(['bookverse', 'production', 'mydb_backup', 'BOOKVERSE_TEST', ''])(
    'refuses a database that is not on the allow-list: %p',
    (database) => {
      expect(resetRefusal({ ...allowed, database })).toMatch(
        /database ".*" is not one of mydb, bookverse_dev, bookverse_test/,
      );
    },
  );

  it('refuses when NODE_ENV is production', () => {
    expect(resetRefusal({ ...allowed, nodeEnv: 'production' })).toMatch(
      /NODE_ENV is production/,
    );
  });

  it('lists every reason at once', () => {
    expect(
      resetRefusal({ confirmed: false, host: 'db', database: 'shop' }),
    ).toBe(
      'Refusing to reset the database: it was not confirmed (pass --yes-reset); MYSQL_HOST "db" is not one of localhost, 127.0.0.1, ::1; database "shop" is not one of mydb, bookverse_dev, bookverse_test. Nothing was changed.',
    );
  });

  it('assertResetAllowed throws the refusal', () => {
    expect(() => assertResetAllowed({ ...allowed, confirmed: false })).toThrow(
      /not confirmed/,
    );
    expect(() => assertResetAllowed(allowed)).not.toThrow();
  });
});
