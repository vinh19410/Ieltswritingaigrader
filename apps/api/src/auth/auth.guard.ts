import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { verifyToken } from '@clerk/backend';
import type { Request } from 'express';

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly clerkSecretKey: string;

  constructor(private readonly configService: ConfigService) {
    this.clerkSecretKey = this.configService.getOrThrow<string>('CLERK_SECRET_KEY');
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const authHeader = request.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or invalid authorization header');
    }

    const token = authHeader.slice(7);

    try {
      const payload = await verifyToken(token, {
        secretKey: this.clerkSecretKey,
      });

      if (!payload.sub) {
        throw new UnauthorizedException('Token missing subject claim');
      }

      (request as unknown as import('./authenticated-request.interface').AuthenticatedRequest).userId = payload.sub;
      return true;
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new UnauthorizedException('Invalid token');
    }
  }
}
