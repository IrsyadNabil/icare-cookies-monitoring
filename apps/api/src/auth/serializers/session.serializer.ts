import { Injectable } from '@nestjs/common';
import { PassportSerializer } from '@nestjs/passport';
import type { AuthUser } from '@cookies/shared';
import { AuthService } from '../services/auth.service';

interface SerializedSessionUser {
  id: number;
}

@Injectable()
export class SessionSerializer extends PassportSerializer {
  constructor(private readonly authService: AuthService) {
    super();
  }

  serializeUser(
    user: AuthUser,
    done: (err: Error | null, payload?: SerializedSessionUser) => void,
  ): void {
    done(null, { id: user.id });
  }

  async deserializeUser(
    payload: SerializedSessionUser,
    done: (err: Error | null, user?: AuthUser | false) => void,
  ): Promise<void> {
    try {
      if (!payload || typeof payload.id !== 'number') {
        done(null, false);
        return;
      }

      const user = await this.authService.findUserById(payload.id);
      if (!user) {
        done(null, false);
        return;
      }

      done(null, user);
    } catch (error) {
      done(error instanceof Error ? error : new Error('Gagal memuat sesi.'));
    }
  }
}
