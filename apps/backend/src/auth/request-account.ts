import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';
import { Account } from '../account/entities/account.entity';

export type RequestWithAccount = Request & { account?: Account };

/** The signed-in account that SessionGuard attached to the request. */
export const CurrentAccount = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Account => {
    const request = context.switchToHttp().getRequest<RequestWithAccount>();
    if (!request.account) {
      throw new Error('CurrentAccount used on a route without SessionGuard');
    }
    return request.account;
  },
);
