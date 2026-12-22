import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Ip,
  Post,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Account } from '../account/entities/account.entity';
import { AuthConfig } from './auth-config';
import {
  AccountView,
  AUTH_CONFIG,
  AuthService,
  SignedIn,
  toAccountView,
} from './auth.service';
import { readCookie, sessionCookie } from './cookies';
import { CsrfGuard } from './csrf.guard';
import { LoginDto } from './dto/login.dto';
import { NoStoreInterceptor } from './no-store.interceptor';
import { RegisterDto } from './dto/register.dto';
import { CurrentAccount } from './request-account';
import { SessionGuard } from './session.guard';

/**
 * Sign-up, sign-in and sign-out. The session lives in an httpOnly cookie;
 * the token never appears in a response body.
 */
@Controller('auth')
@UseGuards(CsrfGuard)
@UseInterceptors(NoStoreInterceptor)
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccountView> {
    return this.signedIn(await this.auth.register(dto), res);
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    // The socket's address: no "trust proxy" is configured, so a forwarded
    // header from a client is never believed.
    @Ip() ip: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccountView> {
    return this.signedIn(await this.auth.login(dto, ip ?? 'unknown'), res);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(
      readCookie(req.headers.cookie, this.config.cookieName),
    );
    res.setHeader(
      'Set-Cookie',
      sessionCookie(this.config.cookieName, '', {
        secure: this.config.cookieSecure,
        maxAgeSeconds: 0,
      }),
    );
  }

  /**
   * Who is signed in, for pages that work either way: 200 with the account
   * or with null, so a signed-out visit is not reported as a failed
   * request. /auth/me stays for callers that require a session.
   */
  @Get('session')
  async session(@Req() req: Request): Promise<{ account: AccountView | null }> {
    const account = await this.auth.accountForToken(
      readCookie(req.headers.cookie, this.config.cookieName),
    );
    return { account: account ? toAccountView(account) : null };
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@CurrentAccount() account: Account): AccountView {
    return toAccountView(account);
  }

  private signedIn({ account, token }: SignedIn, res: Response): AccountView {
    res.setHeader(
      'Set-Cookie',
      sessionCookie(this.config.cookieName, token, {
        secure: this.config.cookieSecure,
        maxAgeSeconds: Math.floor(this.config.sessionTtlMs / 1000),
      }),
    );
    return account;
  }
}
