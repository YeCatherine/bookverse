import { HttpException, UnauthorizedException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { Account } from '../account/entities/account.entity';
import { AuthService } from './auth.service';
import type { Session } from './entities/session.entity';
import { LoginIpLimit, MAX_SIGN_INS_PER_IP } from './login-ip-limit';
import { LoginThrottle } from './login-throttle';
import { hashPassword } from './password';

const password = 'a long synthetic passphrase';
const reader = {
  id: 2,
  email: 'reader@example.test',
  displayName: 'Reader',
  role: 'reader',
} as Account;

describe('AuthService.login against a flood of new emails', () => {
  let service: AuthService;
  let throttle: LoginThrottle;

  beforeAll(async () => {
    const passwordHash = await hashPassword(password);
    const accounts = {
      findOne: async ({ where }: { where: { email: string } }) =>
        where.email === reader.email ? { ...reader, passwordHash } : null,
    } as unknown as Repository<Account>;
    const sessions = {
      delete: async () => undefined,
      create: (session: object) => session,
      save: async (session: object) => session,
    } as unknown as Repository<Session>;
    throttle = new LoginThrottle();
    service = new AuthService(
      accounts,
      sessions,
      throttle,
      new LoginIpLimit(),
      { cookieName: 'session', cookieSecure: false, sessionTtlMs: 1000 },
    );
  });

  const flooder = '203.0.113.1';
  const other = '203.0.113.2';

  it('limits the address that floods, and still lets another address sign in', async () => {
    const flood = await Promise.allSettled(
      Array.from({ length: MAX_SIGN_INS_PER_IP + 10 }, (_, i) =>
        service.login({ email: `flood${i}@example.test`, password }, flooder),
      ),
    );
    const reasons = flood.map((r) =>
      r.status === 'rejected' ? r.reason : null,
    );
    expect(
      reasons.filter((e) => e instanceof UnauthorizedException),
    ).toHaveLength(MAX_SIGN_INS_PER_IP);
    const refused = reasons.filter(
      (e) => e instanceof HttpException && e.getStatus() === 429,
    );
    expect(refused).toHaveLength(10);

    // The flood added no more emails than the address was allowed to try.
    expect(throttle.size).toBe(MAX_SIGN_INS_PER_IP);

    // The flooder is refused even for an email it never tried...
    await expect(
      service.login({ email: reader.email, password }, flooder),
    ).rejects.toMatchObject({ status: 429 });
    // ...while another address signs in, with an email never seen before.
    const signedIn = await service.login(
      { email: reader.email, password },
      other,
    );
    expect(signedIn.account.id).toBe(reader.id);
    expect(throttle.size).toBe(MAX_SIGN_INS_PER_IP);
  });
});
