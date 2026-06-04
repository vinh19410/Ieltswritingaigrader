import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { verifyToken } from '@clerk/backend';
import type { Request } from 'express';
import type { AuthenticatedRequest } from '../auth/authenticated-request.interface';

@Injectable()
export class OptionalAuthGuard implements CanActivate {
  private readonly clerkSecretKey: string;

  constructor(private readonly configService: ConfigService) {
    this.clerkSecretKey = this.configService.getOrThrow<string>('CLERK_SECRET_KEY');
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const authHeader = request.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) return true;

    try {
      const token = authHeader.slice(7);
      const payload = await verifyToken(token, { secretKey: this.clerkSecretKey });
      if (payload.sub) {
        (request as unknown as AuthenticatedRequest).userId = payload.sub;
      }
    } catch {
      // Ignore invalid token — continue without userId
    }

    return true;
  }
}
