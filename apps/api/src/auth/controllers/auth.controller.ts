import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { AuthUser } from '@cookies/shared';
import type { Request, Response } from 'express';
import { CurrentUser } from '../decorators/current-user.decorator';
import { AuthenticatedGuard } from '../guards/authenticated.guard';
import { LocalAuthGuard } from '../guards/local-auth.guard';
import { LoginThrottlerGuard } from '../guards/login-throttler.guard';
import { AuthService } from '../services/auth.service';
import {
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from '../session.config';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(LoginThrottlerGuard, LocalAuthGuard)
  async login(@CurrentUser() user: AuthUser) {
    await this.authService.recordActivity(user.id, 'LOGIN');
    return {
      message: 'Berhasil masuk.',
      user,
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const activeUser = req.user;
    if (activeUser) {
      await this.authService.recordActivity(activeUser.id, 'LOGOUT');
    }

    if (typeof req.logout === 'function') {
      await new Promise<void>((resolve, reject) => {
        req.logout((err) => {
          if (err) {
            reject(
              err instanceof Error ? err : new Error('Gagal keluar dari sesi.'),
            );
            return;
          }
          resolve();
        });
      });
    }

    if (req.session) {
      await new Promise<void>((resolve, reject) => {
        req.session.destroy((err) => {
          if (err) {
            reject(
              err instanceof Error
                ? err
                : new Error('Gagal menghapus sesi pengguna.'),
            );
            return;
          }
          resolve();
        });
      });
    }

    res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions());

    return {
      message: 'Berhasil keluar.',
    };
  }

  @Get('me')
  @UseGuards(AuthenticatedGuard)
  me(@CurrentUser() user: AuthUser) {
    return { user };
  }
}
