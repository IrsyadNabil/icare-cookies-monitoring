import { SetMetadata } from '@nestjs/common';
import type { PeranType } from '@cookies/shared';

export const ROLES_KEY = 'roles';

export const Roles = (...roles: PeranType[]) => SetMetadata(ROLES_KEY, roles);
