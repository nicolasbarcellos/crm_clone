import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { BullModule } from '@nestjs/bullmq';
import { FlowsService } from './flows.service';
import { FlowExecutionQueue } from './queues/flow-execution-queue';
import { PrismaModule } from '../database/prisma/prisma.module';
import { MessagesModule } from '../api/messages/messages.module';
import { FlowsController } from './flows.controller';
import { FlowEmailDeliveryProgressService } from './services/flow-email-delivery-progress.service';
import { FlowChannelDeliveryProgressService } from './services/flow-channel-delivery-progress.service';
import { FlowProcessor } from './workers/flow.worker';
import { PlayersDatabaseService } from '../integrations/players/players-database.service';
import { AudiencesModule } from '../audiences/audiences.module';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'flow-execution',
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: {
          age: 86400,
          count: 10000,
        },
        removeOnFail: {
          age: 604800,
          count: 5000,
        },
      },
    }),
    PrismaModule,
    MessagesModule,
    HttpModule,
    AudiencesModule,
  ],
  controllers: [FlowsController],
  providers: [
    FlowsService,
    FlowExecutionQueue,
    FlowEmailDeliveryProgressService,
    FlowChannelDeliveryProgressService,
    FlowProcessor,
    PlayersDatabaseService,
  ],
  exports: [FlowsService, FlowExecutionQueue, FlowEmailDeliveryProgressService, FlowChannelDeliveryProgressService],
})
export class FlowsModule {}
