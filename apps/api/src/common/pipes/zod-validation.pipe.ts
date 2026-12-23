import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PipeTransform,
} from '@nestjs/common';
import type { ZodSchema } from 'zod';

@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: ZodSchema) {}

  transform(value: unknown, _metadata: ArgumentMetadata): unknown {
    void _metadata;
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const firstIssue = result.error.issues[0];
      throw new BadRequestException({
        message: firstIssue?.message ?? 'Data yang dikirim tidak valid.',
        errors: result.error.flatten().fieldErrors,
      });
    }
    return result.data;
  }
}
