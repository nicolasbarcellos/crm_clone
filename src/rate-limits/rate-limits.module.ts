import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from '../database/prisma/prisma.module';
import { RateLimitConfigModule } from '../rate-limit-config/rate-limit-config.module';
import { RateLimitsController } from './rate-limits.controller';
import { RateLimitsService } from './rate-limits.service';

@Module({
  imports: [
    PrismaModule,
    RateLimitConfigModule,
    BullModule.registerQueue(
      { name: 'email' },
      { name: 'sms' },
      { name: 'push' },
    ),
  ],
  controllers: [RateLimitsController],
  providers: [RateLimitsService],
  exports: [RateLimitsService],
})
export class RateLimitsModule {}
