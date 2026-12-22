export const MAX_FAILED_SIGN_INS = 5;
export const FAILED_SIGN_IN_WINDOW_MS = 15 * 60 * 1000;
/**
 * Emails tracked at most. Room is made by dropping expired entries, then the
 * oldest that are not locked out; a locked-out email is never dropped, so
 * flooding new emails cannot clear a lockout.
 */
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
 * shared store (and a per-address limit) instead. There is no per-address
 * limit: when every tracked email is locked out, sign-in for any email not
 * yet tracked is refused (429) until the first lockout ends.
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
    if (!this.failures.has(email) && !this.makeRoom()) return this.roomWaitMs();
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
      if (this.makeRoom())
        this.failures.set(email, { count: 1, since: this.now() });
    }
  }

  recordSuccess(email: string): void {
    this.failures.delete(email);
  }

  /**
   * Keeps the map bounded: guessing at many emails cannot grow it forever.
   * Never drops a locked-out email; false when the map is full of them.
   */
  private makeRoom(): boolean {
    if (this.failures.size < MAX_TRACKED) return true;
    for (const [email, entry] of this.failures) {
      if (this.now() - entry.since >= FAILED_SIGN_IN_WINDOW_MS)
        this.failures.delete(email);
    }
    for (const [email, entry] of this.failures) {
      if (this.failures.size < MAX_TRACKED) break;
      if (entry.count < MAX_FAILED_SIGN_INS) this.failures.delete(email);
    }
    return this.failures.size < MAX_TRACKED;
  }

  /** Until the first lockout ends, when no room can be made for a new email. */
  private roomWaitMs(): number {
    let first = Infinity;
    for (const entry of this.failures.values())
      first = Math.min(first, entry.since);
    return first + FAILED_SIGN_IN_WINDOW_MS - this.now();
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
