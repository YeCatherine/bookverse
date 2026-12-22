import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Account } from '../account/entities/account.entity';
import { readAuthConfig } from './auth-config';
import { AuthController } from './auth.controller';
import { AUTH_CONFIG, AuthService } from './auth.service';
import { CsrfGuard } from './csrf.guard';
import { EditorGuard } from './editor.guard';
import { Session } from './entities/session.entity';
import { LoginIpLimit } from './login-ip-limit';
import { LoginThrottle } from './login-throttle';
import { SessionGuard } from './session.guard';

@Module({
  imports: [TypeOrmModule.forFeature([Account, Session])],
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionGuard,
    CsrfGuard,
    EditorGuard,
    { provide: LoginThrottle, useFactory: () => new LoginThrottle() },
    { provide: LoginIpLimit, useFactory: () => new LoginIpLimit() },
    { provide: AUTH_CONFIG, useFactory: () => readAuthConfig() },
  ],
  exports: [AuthService, SessionGuard, CsrfGuard, EditorGuard, AUTH_CONFIG],
})
export class AuthModule {}
