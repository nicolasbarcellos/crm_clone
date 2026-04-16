import { Module } from '@nestjs/common';
import { MessagesController } from './messages.controller';
import { MessagesService } from './messages.service';
import { PrismaModule } from '../../database/prisma/prisma.module';
import { QueuesModule } from '../../queues/queues.module';
import { TemplateRenderService } from '../../common/services/template-render.service';
import { MessageDispatchService } from './services/message-dispatch.service';
import { UnsubscribeModule } from '../../api/unsubscribe/unsubscribe.module';

@Module({
  imports: [PrismaModule, QueuesModule, UnsubscribeModule],
  controllers: [MessagesController],
  providers: [MessagesService, TemplateRenderService, MessageDispatchService],
  exports: [MessagesService, TemplateRenderService, MessageDispatchService],
})
export class MessagesModule {}
