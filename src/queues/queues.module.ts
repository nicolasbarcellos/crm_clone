import { Module } from '@nestjs/common';
import { EmailQueue } from './email.queue';
import { SmsQueue } from './sms.queue';
import { PushQueue } from './push.queue';
import { RetryQueue } from './retry.queue';
import { RateLimitValidator } from '../common/helpers/rate-limit-validator';
import { PrismaModule } from '../database/prisma/prisma.module';
import { RateLimitConfigModule } from '../rate-limit-config/rate-limit-config.module';

@Module({
  imports: [PrismaModule, RateLimitConfigModule],
  providers: [EmailQueue, SmsQueue, PushQueue, RetryQueue, RateLimitValidator],
  exports: [EmailQueue, SmsQueue, PushQueue, RetryQueue],
})
export class QueuesModule {}