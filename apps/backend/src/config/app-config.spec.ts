import {
  DEFAULT_CORS_ORIGINS,
  DEFAULT_PORT,
  readAppConfig,
} from './app-config';

describe('readAppConfig', () => {
  it('falls back to the documented defaults', () => {
    expect(readAppConfig({})).toEqual({
      port: DEFAULT_PORT,
      corsOrigins: DEFAULT_CORS_ORIGINS,
    });
  });

  it('reads PORT and a comma-separated CORS_ORIGIN list', () => {
    expect(
      readAppConfig({
        PORT: '5302',
        CORS_ORIGIN: 'http://localhost:5301, http://127.0.0.1:5301',
      }),
    ).toEqual({
      port: 5302,
      corsOrigins: ['http://localhost:5301', 'http://127.0.0.1:5301'],
    });
  });

  it('treats blank values as unset', () => {
    expect(readAppConfig({ PORT: ' ', CORS_ORIGIN: ' , ' })).toEqual({
      port: DEFAULT_PORT,
      corsOrigins: DEFAULT_CORS_ORIGINS,
    });
  });

  it.each(['abc', '0', '70000', '3000.5'])('rejects PORT=%s', (port) => {
    expect(() => readAppConfig({ PORT: port })).toThrow(/PORT must be/);
  });
});
