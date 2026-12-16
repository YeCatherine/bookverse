export const MAX_FAILED_SIGN_INS = 5;
export const FAILED_SIGN_IN_WINDOW_MS = 15 * 60 * 1000;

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
      this.failures.set(email, { count: 1, since: this.now() });
    }
  }

  recordSuccess(email: string): void {
    this.failures.delete(email);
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
