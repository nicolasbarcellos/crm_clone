import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CampaignType,
  MessageQueue,
} from '@prisma/client';
import { SmtpEmailService } from '../../integrations/email/smtp-email.service';
import { PrismaService } from '../../database/prisma/prisma.service';
import { DynamicRateLimiterService } from '../../rate-limit-config/dynamic-rate-limiter.service';
import { MessageQueueStatusService } from '../services/message-queue-status.service';
import { BaseDeliveryWorker } from './base-delivery.worker';
import { TemplatedMessagePayload } from '../../common/types/message-queue-payload.types';
import { FlowEmailDeliveryProgressService } from '../../flows/services/flow-email-delivery-progress.service';

@Injectable()
export class EmailWorker extends BaseDeliveryWorker<{ messageQueueId: string }> {
  constructor(
    private readonly smtpEmailService: SmtpEmailService,
    private readonly flowEmailDeliveryProgressService: FlowEmailDeliveryProgressService,
    configService: ConfigService,
    prisma: PrismaService,
    dynamicRateLimiterService: DynamicRateLimiterService,
    messageQueueStatusService: MessageQueueStatusService,
  ) {
    super(configService, prisma, dynamicRateLimiterService, messageQueueStatusService, {
      queueName: 'email',
      campaignType: CampaignType.EMAIL,
      concurrency: 10,
      loggerContext: EmailWorker.name,
    });
  }

  protected async sendMessage(messageQueue: MessageQueue): Promise<{ providerMessageId: string }> {
    const payload = messageQueue.payload as unknown as TemplatedMessagePayload;
    const unsubscribeUrl = payload.unsubscribeUrl;

    const result = await this.smtpEmailService.sendEmail({
      to: messageQueue.recipientEmail,
      subject: payload.template.subject,
      html: payload.renderedContent.html,
      text: payload.renderedContent.text,
      unsubscribeUrl,
    });

    return { providerMessageId: result.messageId };
  }

  protected getCompletedStatusData(providerMessageId: string) {
    return {
      completedAt: new Date(),
      sesMessageId: providerMessageId,
    };
  }

  protected async onDeliverySuccess(messageQueue: MessageQueue): Promise<void> {
    await this.flowEmailDeliveryProgressService.handleEmailDeliverySuccess(messageQueue);
  }

  protected async onDeliveryFailure(
    messageQueue: MessageQueue,
    error: { message: string },
  ): Promise<void> {
    await this.flowEmailDeliveryProgressService.handleEmailDeliveryFailure(messageQueue, error.message);
  }

}
