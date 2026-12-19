export const MAX_FAILED_SIGN_INS = 5;
export const FAILED_SIGN_IN_WINDOW_MS = 15 * 60 * 1000;
/** Emails tracked at most; expired entries go first, then the oldest. */
export const MAX_TRACKED = 10_000;

interface Failures {
  count: number;
  since: number;
}

/**
 * Slows password guessing against one account: after five wrong passwords
 * for an email within 15 minutes, sign-in for that email is refused until
 * the window has passed. A correct password clears the count.
 *
 * The counts live in this process's memory, so they reset on restart and
 * are not shared between instances; a multi-instance deployment needs a
 * shared store (and a per-address limit) instead.
 */
export class LoginThrottle {
  private readonly failures = new Map<string, Failures>();

  constructor(private readonly now: () => number = Date.now) {}

  /**
   * Counts an attempt before the password is checked, so attempts that
   * arrive together cannot all pass the check while the first ones are still
   * hashing. Returns milliseconds to wait (the attempt is refused and not
   * counted), or 0 (counted; a correct password clears it again).
   */
  begin(email: string): number {
    const wait = this.retryAfterMs(email);
    if (wait > 0) return wait;
    this.recordFailure(email);
    return 0;
  }

  /** Milliseconds until `email` may try again; 0 when it may now. */
  retryAfterMs(email: string): number {
    const entry = this.current(email);
    if (!entry || entry.count < MAX_FAILED_SIGN_INS) return 0;
    return entry.since + FAILED_SIGN_IN_WINDOW_MS - this.now();
  }

  recordFailure(email: string): void {
    const entry = this.current(email);
    if (entry) {
      entry.count += 1;
    } else {
      this.makeRoom();
      this.failures.set(email, { count: 1, since: this.now() });
    }
  }

  recordSuccess(email: string): void {
    this.failures.delete(email);
  }

  /** Keeps the map bounded: guessing at many emails cannot grow it forever. */
  private makeRoom(): void {
    if (this.failures.size < MAX_TRACKED) return;
    for (const [email, entry] of this.failures) {
      if (this.now() - entry.since >= FAILED_SIGN_IN_WINDOW_MS)
        this.failures.delete(email);
    }
    while (this.failures.size >= MAX_TRACKED) {
      const oldest = this.failures.keys().next().value as string;
      this.failures.delete(oldest);
    }
  }

  get size(): number {
    return this.failures.size;
  }

  private current(email: string): Failures | undefined {
    const entry = this.failures.get(email);
    if (entry && this.now() - entry.since >= FAILED_SIGN_IN_WINDOW_MS) {
      this.failures.delete(email);
      return undefined;
    }
    return entry;
  }
}
