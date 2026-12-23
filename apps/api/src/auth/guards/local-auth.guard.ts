import {
  BadRequestException,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { loginSchema } from '@cookies/shared';
import type { Request } from 'express';

@Injectable()
export class LocalAuthGuard extends AuthGuard('local') {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();

    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      throw new BadRequestException({
        message: firstIssue?.message ?? 'Username atau kata sandi tidak valid.',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    request.body = parsed.data;

    const result = (await super.canActivate(context)) as boolean;
    await super.logIn(request);
    return result;
  }
}
