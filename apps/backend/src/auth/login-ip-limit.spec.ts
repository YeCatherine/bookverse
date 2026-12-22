import {
  clientKey,
  IP_WINDOW_MS,
  LoginIpLimit,
  MAX_SIGN_INS_PER_IP,
  MAX_TRACKED_IPS,
} from './login-ip-limit';

describe('LoginIpLimit', () => {
  let now: number;
  let limit: LoginIpLimit;

  beforeEach(() => {
    now = 1_000_000;
    limit = new LoginIpLimit(() => now);
  });

  const attempt = (ip: string, times: number) =>
    Array.from({ length: times }, () => limit.begin(ip));

  it('lets an address try up to the limit, then refuses until the window ends', () => {
    const results = attempt('203.0.113.1', MAX_SIGN_INS_PER_IP + 5);
    expect(results.filter((w) => w === 0)).toHaveLength(MAX_SIGN_INS_PER_IP);
    expect(results.at(-1)).toBe(IP_WINDOW_MS);
    now += IP_WINDOW_MS - 1;
    expect(limit.begin('203.0.113.1')).toBe(1);
    now += 1;
    expect(limit.begin('203.0.113.1')).toBe(0);
  });

  it('counts each address on its own', () => {
    attempt('203.0.113.1', MAX_SIGN_INS_PER_IP);
    expect(limit.begin('203.0.113.1')).toBeGreaterThan(0);
    expect(limit.begin('203.0.113.2')).toBe(0);
  });

  it('does not count a refused attempt, so the window does not slide', () => {
    attempt('203.0.113.1', MAX_SIGN_INS_PER_IP);
    now += 60_000;
    attempt('203.0.113.1', 50);
    now += IP_WINDOW_MS - 60_000;
    expect(limit.begin('203.0.113.1')).toBe(0);
  });

  it('stays bounded when many addresses try, and never refuses a new one', () => {
    for (let i = 0; i < MAX_TRACKED_IPS + 50; i++)
      expect(limit.begin(`ip-${i}`)).toBe(0);
    expect(limit.size).toBeLessThanOrEqual(MAX_TRACKED_IPS);
    // The newest are kept: its second attempt is counted, not a first.
    attempt(`ip-${MAX_TRACKED_IPS + 49}`, MAX_SIGN_INS_PER_IP - 1);
    expect(limit.begin(`ip-${MAX_TRACKED_IPS + 49}`)).toBeGreaterThan(0);
  });

  it('drops expired addresses before live ones when the map is full', () => {
    limit.begin('old');
    now += IP_WINDOW_MS;
    for (let i = 0; i < MAX_TRACKED_IPS - 1; i++) limit.begin(`ip-${i}`);
    expect(limit.size).toBe(MAX_TRACKED_IPS);
    limit.begin('new');
    expect(limit.size).toBe(MAX_TRACKED_IPS);
    // 'ip-0' is live and kept: it is still on its first attempt, not reset.
    attempt('ip-0', MAX_SIGN_INS_PER_IP - 1);
    expect(limit.begin('ip-0')).toBeGreaterThan(0);
  });
});

describe('clientKey', () => {
  it('keeps an IPv4 address as it is', () => {
    expect(clientKey('203.0.113.1')).toBe('203.0.113.1');
  });

  it('reads an IPv4-mapped IPv6 address as IPv4', () => {
    expect(clientKey('::ffff:203.0.113.7')).toBe('203.0.113.7');
  });

  it('counts an IPv6 address by its /64, which one host can usually spend freely', () => {
    expect(clientKey('2001:db8:1:2:aaaa::1')).toBe('2001:db8:1:2::/64');
    expect(clientKey('2001:DB8:1:2:bbbb:cccc:dddd:eeee')).toBe(
      '2001:db8:1:2::/64',
    );
    expect(clientKey('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(clientKey('::1')).toBe('0:0:0:0::/64');
  });
});

describe('LoginIpLimit with IPv6', () => {
  it('one /64 shares a single limit, however many addresses it uses', () => {
    let now = 1_000_000;
    const limit = new LoginIpLimit(() => now);
    const results = Array.from({ length: MAX_SIGN_INS_PER_IP + 1 }, (_, i) =>
      limit.begin(`2001:db8:1:2::${(i + 1).toString(16)}`),
    );
    expect(results.filter((w) => w === 0)).toHaveLength(MAX_SIGN_INS_PER_IP);
    expect(results.at(-1)).toBeGreaterThan(0);
    expect(limit.begin('2001:db8:1:3::1')).toBe(0);
    now += IP_WINDOW_MS;
    expect(limit.begin('2001:db8:1:2::ffff')).toBe(0);
  });
});
