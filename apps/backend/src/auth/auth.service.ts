import {
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, MoreThan, QueryFailedError, Repository } from 'typeorm';
import { Account, AccountRole } from '../account/entities/account.entity';
import { AuthConfig } from './auth-config';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { Session } from './entities/session.entity';
import { LoginIpLimit } from './login-ip-limit';
import { LoginThrottle } from './login-throttle';
import { hashPassword, verifyAgainstDummy, verifyPassword } from './password';
import { hashSessionToken, newSessionToken } from './session-token';

export const AUTH_CONFIG = Symbol('AUTH_CONFIG');

/** What the API tells a client about an account. */
export interface AccountView {
  id: number;
  email: string;
  displayName: string;
  role: AccountRole;
}

export interface SignedIn {
  account: AccountView;
  /** The new session token, for the cookie only. */
  token: string;
}

export const toAccountView = ({
  id,
  email,
  displayName,
  role,
}: Account): AccountView => ({ id, email, displayName, role });

const WRONG_CREDENTIALS = 'Email or password is incorrect';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(Account)
    private readonly accounts: Repository<Account>,
    @InjectRepository(Session)
    private readonly sessions: Repository<Session>,
    private readonly throttle: LoginThrottle,
    private readonly ipLimit: LoginIpLimit,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  async register(dto: RegisterDto): Promise<SignedIn> {
    const taken = (await this.accounts.countBy({ email: dto.email })) > 0;
    if (taken) throw emailTaken();
    let account: Account;
    try {
      account = await this.accounts.save(
        this.accounts.create({
          email: dto.email,
          displayName: dto.displayName,
          passwordHash: await hashPassword(dto.password),
          role: 'reader',
        }),
      );
    } catch (error) {
      // Two registrations for one email at the same time.
      if (isDuplicateEntry(error)) throw emailTaken();
      throw error;
    }
    return this.startSession(account);
  }

  async login({ email, password }: LoginDto, ip: string): Promise<SignedIn> {
    // Counted now, before the slow hash: parallel guesses share the limit.
    // The address is checked first, so an address over its limit adds
    // nothing to the per-email counts.
    const waitMs = this.ipLimit.begin(ip) || this.throttle.begin(email);
    if (waitMs > 0) {
      const minutes = Math.ceil(waitMs / 60000);
      throw new HttpException(
        `Too many sign-in attempts. Try again in ${minutes} minute${
          minutes === 1 ? '' : 's'
        }.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const account = await this.accounts.findOne({
      where: { email },
      select: {
        id: true,
        email: true,
        displayName: true,
        role: true,
        passwordHash: true,
      },
    });
    const valid = account
      ? await verifyPassword(account.passwordHash, password)
      : await verifyAgainstDummy(password);
    if (!account || !valid) throw new UnauthorizedException(WRONG_CREDENTIALS);
    this.throttle.recordSuccess(email);
    return this.startSession(account);
  }

  /** The account a session token belongs to, if the session is live. */
  async accountForToken(token: string | undefined): Promise<Account | null> {
    if (!token) return null;
    const session = await this.sessions.findOne({
      where: {
        tokenHash: hashSessionToken(token),
        expiresAt: MoreThan(new Date()),
      },
      relations: { account: true },
    });
    return session?.account ?? null;
  }

  async logout(token: string | undefined): Promise<void> {
    if (!token) return;
    await this.sessions.delete({ tokenHash: hashSessionToken(token) });
  }

  private async startSession(account: Account): Promise<SignedIn> {
    const token = newSessionToken();
    const now = Date.now();
    await this.sessions.delete({
      account: { id: account.id },
      expiresAt: LessThan(new Date(now)),
    });
    await this.sessions.save(
      this.sessions.create({
        tokenHash: hashSessionToken(token),
        account: { id: account.id },
        expiresAt: new Date(now + this.config.sessionTtlMs),
      }),
    );
    return { account: toAccountView(account), token };
  }
}

const emailTaken = () =>
  new ConflictException('An account with this email already exists');

const isDuplicateEntry = (error: unknown) =>
  error instanceof QueryFailedError &&
  (error.driverError as { code?: string } | undefined)?.code === 'ER_DUP_ENTRY';
