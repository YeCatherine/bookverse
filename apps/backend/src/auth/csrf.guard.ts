import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Request } from 'express';
import { readAppConfig } from '../config/app-config';

/** Header every state-changing request to a cookie-authenticated route needs. */
export const CSRF_HEADER = 'x-bookverse-csrf';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Cross-site request forgery defence for routes that trust the session
 * cookie, on top of the cookie's SameSite=Lax:
 *
 * - A state-changing request must carry the X-BookVerse-CSRF header. A
 *   page on another site cannot add a custom header without a CORS
 *   preflight, and the preflight only succeeds for CORS_ORIGIN.
 * - A request whose Origin header names a site outside CORS_ORIGIN is
 *   refused outright.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  private readonly allowedOrigins = new Set(readAppConfig().corsOrigins);

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) return true;
    const origin = request.headers.origin;
    if (origin !== undefined && !this.allowedOrigins.has(origin)) {
      throw new ForbiddenException('Request origin is not allowed');
    }
    if (!request.headers[CSRF_HEADER]) {
      throw new ForbiddenException(
        `Missing ${CSRF_HEADER} header on a state-changing request`,
      );
    }
    return true;
  }
}
