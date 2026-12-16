import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { RequestWithAccount } from './request-account';

/**
 * Lets a request through only for an editor. Runs after SessionGuard, which
 * answers 401 without a session; a signed-in reader gets 403.
 */
@Injectable()
export class EditorGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<RequestWithAccount>();
    if (request.account?.role !== 'editor') {
      throw new ForbiddenException('Only editors can change the catalog');
    }
    return true;
  }
}
