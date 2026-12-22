export const MAX_SIGN_INS_PER_IP = 60;
export const IP_WINDOW_MS = 15 * 60 * 1000;
/**
 * Addresses tracked at most. An entry is a short string key and a small
 * object: about 181 bytes for an IPv6 address (measured by
 * scripts/measure-throttle-entry-bytes.mjs), so 100 000 are about 18 MB. When the map is full,
 * expired entries go first and then the oldest, so a new address is never
 * refused for lack of room.
 */
export const MAX_TRACKED_IPS = 100_000;

interface Attempts {
  count: number;
  since: number;
}

/**
 * Caps how many sign-in attempts one address can make: 60 in 15 minutes,
 * counted when the attempt begins (before the password is checked), whether
 * it succeeds or not. Every attempt with a new email adds an entry to
 * LoginThrottle, so this is what stops one address from filling that map
 * and getting every untracked email refused for everyone else.
 *
 * Like LoginThrottle the counts live in this process's memory (reset on
 * restart, not shared between instances). The address is the socket's: the
 * app does not configure "trust proxy", so behind a reverse proxy every
 * client would share the proxy's address and this limit.
 */
export class LoginIpLimit {
  private readonly attempts = new Map<string, Attempts>();

  constructor(private readonly now: () => number = Date.now) {}

  /**
   * Counts an attempt from `ip`. Returns milliseconds to wait (the attempt
   * is refused and not counted), or 0 (counted).
   */
  begin(ip: string): number {
    const entry = this.current(ip);
    if (entry) {
      if (entry.count >= MAX_SIGN_INS_PER_IP)
        return entry.since + IP_WINDOW_MS - this.now();
      entry.count += 1;
      return 0;
    }
    this.makeRoom();
    this.attempts.set(ip, { count: 1, since: this.now() });
    return 0;
  }

  /**
   * Keeps the map bounded. Entries are added in time order, so the expired
   * ones are at the front: the scan stops at the first live one.
   */
  private makeRoom(): void {
    if (this.attempts.size < MAX_TRACKED_IPS) return;
    for (const [ip, entry] of this.attempts) {
      if (this.now() - entry.since < IP_WINDOW_MS) break;
      this.attempts.delete(ip);
    }
    for (const ip of this.attempts.keys()) {
      if (this.attempts.size < MAX_TRACKED_IPS) break;
      this.attempts.delete(ip);
    }
  }

  get size(): number {
    return this.attempts.size;
  }

  private current(ip: string): Attempts | undefined {
    const entry = this.attempts.get(ip);
    if (entry && this.now() - entry.since >= IP_WINDOW_MS) {
      this.attempts.delete(ip);
      return undefined;
    }
    return entry;
  }
}
