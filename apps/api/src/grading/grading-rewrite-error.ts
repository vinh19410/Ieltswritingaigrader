import { InternalServerErrorException } from '@nestjs/common';

export class RewriteGenerationException extends InternalServerErrorException {
  constructor(
    message: string,
    readonly providerStarted: boolean,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}
