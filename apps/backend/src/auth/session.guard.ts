import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthConfig } from './auth-config';
import { AUTH_CONFIG, AuthService } from './auth.service';
import { readCookie } from './cookies';
import { RequestWithAccount } from './request-account';

/** Lets a request through only with a live session cookie. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithAccount>();
    const token = readCookie(request.headers.cookie, this.config.cookieName);
    const account = await this.auth.accountForToken(token);
    if (!account) throw new UnauthorizedException('Sign in to continue');
    request.account = account;
    return true;
  }
}
