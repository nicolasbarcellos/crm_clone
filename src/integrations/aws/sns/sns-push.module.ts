import { Module } from '@nestjs/common';
import { SnsPushService } from './sns-push.service';

@Module({
  providers: [SnsPushService],
  exports: [SnsPushService],
})
export class SnsPushModule {}