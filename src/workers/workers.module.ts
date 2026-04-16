import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { BullModule } from '@nestjs/bullmq';
import { EmailWorker } from './delivery/email.worker';
import { SmsWorker } from './delivery/sms.worker';
import { PushWorker } from './delivery/push.worker';
import { RetryWorker } from './delivery/retry.worker';
import { OutboxSweeperService } from './services/outbox-sweeper.service';
import { WorkerLimiterManagerService } from './services/worker-limiter-manager.service';
import { SmtpEmailModule } from '../integrations/email/smtp-email.module';
import { PrismaModule } from '../database/prisma/prisma.module';
import { RateLimitConfigModule } from '../rate-limit-config/rate-limit-config.module';
import { RetryStrategyService } from './services/retry-strategy.service';
import { MessageQueueStatusService } from './services/message-queue-status.service';
import { QueuesModule } from '../queues/queues.module';
import { HttpModule } from '@nestjs/axios';
import { FlowsModule } from '../flows/flows.module';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    ScheduleModule,
    BullModule.registerQueue({
      name: 'flow-execution',
    }),
    PrismaModule,
    SmtpEmailModule,
    RateLimitConfigModule,
    QueuesModule,
    HttpModule,
    FlowsModule,
  ],
  providers: [
    EmailWorker,
    SmsWorker,
    PushWorker,
    RetryWorker,
    RetryStrategyService,
    MessageQueueStatusService,
    OutboxSweeperService,
    WorkerLimiterManagerService,
  ],
  exports: [EmailWorker, SmsWorker, PushWorker, RetryWorker],
})
export class WorkersModule {}
