import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { validate } from './config/env.validation';
import { PrismaModule } from './database/prisma/prisma.module';
import { SmtpEmailModule } from './integrations/email/smtp-email.module';
import { QueuesModule } from './queues/queues.module';
import { WorkersModule } from './workers/workers.module';
import { TemplatesModule } from './api/templates/templates.module';
import { UnsubscribeModule } from './api/unsubscribe/unsubscribe.module';
import { MessagesModule } from './api/messages/messages.module';
import { FlowsModule } from './flows/flows.module';
import { AudienceSyncModule } from './audience-sync/audience-sync.module';
import { CampaignsModule } from './campaigns/campaigns.module';
import { RateLimitsModule } from './rate-limits/rate-limits.module';
import { AudiencesModule } from './audiences/audiences.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { AuthModule } from './auth/auth.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate,
      envFilePath: '.env',
    }),
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST,
        port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
        password: process.env.REDIS_PASSWORD || undefined,
      },
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    SmtpEmailModule,
    QueuesModule,
    WorkersModule,
    TemplatesModule,
    UnsubscribeModule,
    MessagesModule,
    FlowsModule,
    AudienceSyncModule,
    CampaignsModule,
    RateLimitsModule,
    AudiencesModule,
    DashboardModule,
    AuthModule,
  ],
})
export class AppModule {}
