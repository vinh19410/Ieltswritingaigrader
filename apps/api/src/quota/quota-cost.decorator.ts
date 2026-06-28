import { SetMetadata } from '@nestjs/common';

export const QUOTA_COST_METADATA_KEY = 'quotaCost';

export const QuotaCost = (cost: number) => SetMetadata(QUOTA_COST_METADATA_KEY, cost);
