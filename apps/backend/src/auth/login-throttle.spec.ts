import {
  FAILED_SIGN_IN_WINDOW_MS,
  LoginThrottle,
  MAX_FAILED_SIGN_INS,
  MAX_TRACKED,
} from './login-throttle';

describe('LoginThrottle', () => {
  let now: number;
  let throttle: LoginThrottle;

  beforeEach(() => {
    now = 1_000_000;
    throttle = new LoginThrottle(() => now);
  });

  const fail = (email: string, times: number) => {
    for (let i = 0; i < times; i++) throttle.recordFailure(email);
  };

  it('lets an email try until it reaches the failure limit', () => {
    fail('a@example.test', MAX_FAILED_SIGN_INS - 1);
    expect(throttle.retryAfterMs('a@example.test')).toBe(0);
    fail('a@example.test', 1);
    expect(throttle.retryAfterMs('a@example.test')).toBe(
      FAILED_SIGN_IN_WINDOW_MS,
    );
  });

  it('counts each email on its own', () => {
    fail('a@example.test', MAX_FAILED_SIGN_INS);
    expect(throttle.retryAfterMs('b@example.test')).toBe(0);
  });

  it('opens again once the window from the first failure has passed', () => {
    fail('a@example.test', MAX_FAILED_SIGN_INS);
    now += FAILED_SIGN_IN_WINDOW_MS - 1;
    expect(throttle.retryAfterMs('a@example.test')).toBe(1);
    now += 1;
    expect(throttle.retryAfterMs('a@example.test')).toBe(0);
    // A new failure starts a new window rather than extending the old one.
    fail('a@example.test', 1);
    expect(throttle.retryAfterMs('a@example.test')).toBe(0);
  });

  it('forgets the failures after a successful sign-in', () => {
    fail('a@example.test', MAX_FAILED_SIGN_INS - 1);
    throttle.recordSuccess('a@example.test');
    fail('a@example.test', MAX_FAILED_SIGN_INS - 1);
    expect(throttle.retryAfterMs('a@example.test')).toBe(0);
  });

  it('counts an attempt when it begins, so a burst shares the limit', () => {
    const results = Array.from({ length: 20 }, () =>
      throttle.begin('a@example.test'),
    );
    expect(results.filter((w) => w === 0)).toHaveLength(MAX_FAILED_SIGN_INS);
    throttle.recordSuccess('a@example.test');
    expect(throttle.begin('a@example.test')).toBe(0);
  });

  it('stays bounded when many emails are tried', () => {
    for (let i = 0; i < MAX_TRACKED + 50; i++)
      throttle.recordFailure(`u${i}@example.test`);
    expect(throttle.size).toBeLessThanOrEqual(MAX_TRACKED);
    // The newest are kept.
    expect(throttle.retryAfterMs(`u${MAX_TRACKED + 49}@example.test`)).toBe(0);
  });

  it('keeps a locked email locked while new emails flood the map', () => {
    fail('victim@example.test', MAX_FAILED_SIGN_INS);
    for (let i = 0; i < MAX_TRACKED + 50; i++)
      throttle.begin(`flood${i}@example.test`);
    expect(throttle.size).toBeLessThanOrEqual(MAX_TRACKED);
    expect(throttle.retryAfterMs('victim@example.test')).toBeGreaterThan(0);
    expect(throttle.begin('victim@example.test')).toBeGreaterThan(0);
  });

  it('refuses to track a new email when every tracked email is locked', () => {
    for (let i = 0; i < MAX_TRACKED; i++)
      fail(`locked${i}@example.test`, MAX_FAILED_SIGN_INS);
    now += 1000;
    // The caller answers 429 for a positive wait; nothing is evicted.
    const wait = throttle.begin('new@example.test');
    expect(wait).toBe(FAILED_SIGN_IN_WINDOW_MS - 1000);
    expect(throttle.size).toBe(MAX_TRACKED);
    expect(throttle.retryAfterMs('locked0@example.test')).toBeGreaterThan(0);
    // Once the locks expire there is room again.
    now += FAILED_SIGN_IN_WINDOW_MS;
    expect(throttle.begin('new@example.test')).toBe(0);
  });
});
