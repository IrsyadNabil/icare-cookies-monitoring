import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthController } from './controllers/auth.controller';
import { AuthenticatedGuard } from './guards/authenticated.guard';
import { LocalAuthGuard } from './guards/local-auth.guard';
import { LoginThrottlerGuard } from './guards/login-throttler.guard';
import { RolesGuard } from './guards/roles.guard';
import { SessionSerializer } from './serializers/session.serializer';
import { AuthService } from './services/auth.service';
import { sessionRedisProvider } from './session-redis';
import { LocalStrategy } from './strategies/local.strategy';

@Module({
  imports: [
    PrismaModule,
    PassportModule.register({ session: true }),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 10,
      },
    ]),
  ],
  controllers: [AuthController],
  providers: [
    sessionRedisProvider,
    AuthService,
    LocalStrategy,
    SessionSerializer,
    LocalAuthGuard,
    LoginThrottlerGuard,
    AuthenticatedGuard,
    RolesGuard,
  ],
  exports: [AuthService, AuthenticatedGuard, RolesGuard],
})
export class AuthModule {}
