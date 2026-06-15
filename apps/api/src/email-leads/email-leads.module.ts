import { Module } from '@nestjs/common';
import { EmailLeadsService } from './email-leads.service';
import { EmailLeadsController } from './email-leads.controller';

@Module({
  providers: [EmailLeadsService],
  controllers: [EmailLeadsController],
})
export class EmailLeadsModule {}
