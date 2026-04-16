import { Module } from '@nestjs/common';
import { SnsSmsService } from './sns-sms.service';

@Module({
  providers: [SnsSmsService],
  exports: [SnsSmsService],
})
export class SnsSmsModule {}