import { AxiosError, type AxiosResponse } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { checkRights } from '@/lib/offline-rights';

/** A failed request as axios reports it, with the given answer. */
const failed = (status: number, data: unknown) =>
  new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
    status,
    data,
  } as AxiosResponse);

const answers = (outcome: { data: unknown } | Error) =>
  vi
    .spyOn(api, 'get')
    .mockImplementation(async () =>
      outcome instanceof Error ? Promise.reject(outcome) : outcome,
    );

afterEach(() => vi.restoreAllMocks());

describe('checkRights', () => {
  it('reads the offlineAllowed flag of a title that exists', async () => {
    answers({ data: { offlineAllowed: true } });
    expect(await checkRights(1)).toBe('allowed');
    answers({ data: { offlineAllowed: false } });
    expect(await checkRights(1)).toBe('withdrawn');
  });

  it('counts a 404 in the API error shape as withdrawn', async () => {
    answers(failed(404, { statusCode: 404, message: 'Not Found' }));
    expect(await checkRights(1)).toBe('withdrawn');
  });

  it('does not treat a 404 from a portal or proxy as withdrawn', async () => {
    answers(failed(404, '<html><body>Sign in to the network</body></html>'));
    expect(await checkRights(1)).toBe('unknown');
    answers(failed(404, { message: 'not the API shape' }));
    expect(await checkRights(1)).toBe('unknown');
    answers(failed(404, undefined));
    expect(await checkRights(1)).toBe('unknown');
  });

  it('is unknown for other failures', async () => {
    answers(failed(500, { statusCode: 500, message: 'Internal server error' }));
    expect(await checkRights(1)).toBe('unknown');
    answers(new Error('Network Error'));
    expect(await checkRights(1)).toBe('unknown');
  });
});
