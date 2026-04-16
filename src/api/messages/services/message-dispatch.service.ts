import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Prisma, QueueStatus } from '@prisma/client';
import { PrismaService } from '../../../database/prisma/prisma.service';
import { MessageChannel } from '../dto/send-message.dto';
import { EmailQueue, EmailQueueJob } from '../../../queues/email.queue';
import { SmsQueue, SmsQueueJob } from '../../../queues/sms.queue';
import { PushQueue, PushQueueJob } from '../../../queues/push.queue';
import { TemplateRenderService } from '../../../common/services/template-render.service';
import { toPrismaJson } from '../../../common/utils/prisma-json.utils';
import { TokenUtils } from '../../../common/utils/token.utils';
import { HttpChannelPayload, TemplatedMessagePayload } from '../../../common/types/message-queue-payload.types';

export interface DispatchFromTemplateInput {
  channel: MessageChannel;
  recipient: string;
  templateId: string;
  variables?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  campaignId?: string | null;
}

export interface DispatchHttpMessageInput {
  channel: 'SMS' | 'PUSH';
  recipient: string;
  url?: string;
  message: string;
  body?: Record<string, unknown>;
  externalId?: string | number | null;
  metadata?: Record<string, unknown>;
  campaignId?: string | null;
}

@Injectable()
export class MessageDispatchService {
  private readonly logger = new Logger(MessageDispatchService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailQueue: EmailQueue,
    private readonly smsQueue: SmsQueue,
    private readonly pushQueue: PushQueue,
    private readonly templateRenderService: TemplateRenderService,
  ) {}

  async dispatchFromTemplate(input: DispatchFromTemplateInput) {

    const template = await this.prisma.template.findUnique({
      where: { id: input.templateId },
      select: {
        id: true,
        name: true,
        type: true,
        status: true,
        subject: true,
        htmlContent: true,
        textContent: true,
      },
    });

    if (!template) {
      throw new BadRequestException(`Template com ID ${input.templateId} nao encontrado`);
    }

    if (template.status !== 'ACTIVE') {
      throw new BadRequestException(
        `Template ${input.templateId} nao esta ativo (status atual: ${template.status})`,
      );
    }

    if (template.type !== input.channel) {
      throw new BadRequestException(
        `Tipo do template (${template.type}) nao corresponde ao canal (${input.channel})`,
      );
    }

    const variables = input.variables || {};
    const renderedContent = this.templateRenderService.renderTemplate(template, variables);
    const payload: TemplatedMessagePayload = {
      variables,
      renderedContent,
      template: {
        id: template.id,
        name: template.name,
        subject: template.subject,
      },
    };

    if (input.channel === MessageChannel.EMAIL) {
      const suppressed = await this.prisma.suppressionList.findUnique({
        where: { email: input.recipient },
      });

      if (suppressed) {
        const messageQueue = await this.prisma.messageQueue.create({
          data: {
            channel: input.channel,
            recipient: input.recipient,
            recipientEmail: input.recipient,
            recipientPhone: null,
            templateId: input.templateId,
            payload: toPrismaJson<Prisma.InputJsonObject>(payload),
            status: QueueStatus.SUPPRESSED,
            metadata: toPrismaJson<Prisma.InputJsonObject>(input.metadata || {}),
            campaignId: input.campaignId,
          },
        });

        this.logger.log({ event: 'MESSAGE_SUPPRESSED', recipient: input.recipient });

        return { messageQueue, bullJobId: null };
      }

      const token = TokenUtils.generateUnsubscribeToken({ email: input.recipient });
      const apiPrefix = process.env.API_PREFIX || 'api/v1';
      const baseUrl = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
      const unsubscribeUrl = `${baseUrl}/${apiPrefix}/unsubscribe/${token}`;

      payload.unsubscribeUrl = unsubscribeUrl;
    }

    const messageQueue = await this.prisma.messageQueue.create({
      data: {
        channel: input.channel,
        recipient: input.recipient,
        recipientEmail: input.channel === MessageChannel.EMAIL ? input.recipient : null,
        recipientPhone: input.channel === MessageChannel.SMS ? input.recipient : null,
        templateId: input.templateId,
        payload: toPrismaJson<Prisma.InputJsonObject>(payload),
        status: QueueStatus.PENDING,
        metadata: toPrismaJson<Prisma.InputJsonObject>(input.metadata || {}),
        campaignId: input.campaignId,
      },
    });

    this.logger.log({
      event: 'MESSAGE_QUEUE_CREATED',
      messageId: messageQueue.id,
      channel: input.channel,
      recipient: input.recipient,
      templateId: input.templateId,
      status: 'PENDING',
    });

    const bullJobId = await this.dispatchToQueue(messageQueue.id, messageQueue.channel);

    this.logger.log({
      event: 'MESSAGE_DISPATCHED_TO_QUEUE',
      messageId: messageQueue.id,
      bullJobId,
      channel: input.channel,
    });

    return {
      messageQueue,
      bullJobId,
    };
  }

  async dispatchHttpMessage(input: DispatchHttpMessageInput) {
    const payload: HttpChannelPayload = {
      url: input.url,
      message: input.message,
      ...(input.body !== undefined ? { body: input.body } : {}),
      ...(input.externalId !== undefined && input.externalId !== null
        ? { externalId: String(input.externalId) }
        : {}),
    };

    const messageQueue = await this.prisma.messageQueue.create({
      data: {
        channel: input.channel,
        recipient: input.recipient,
        recipientEmail: null,
        recipientPhone: input.channel === 'SMS' ? input.recipient : null,
        recipientDeviceId: input.channel === 'PUSH' ? input.recipient : null,
        templateId: null,
        payload: toPrismaJson<Prisma.InputJsonObject>(payload),
        status: QueueStatus.PENDING,
        metadata: toPrismaJson<Prisma.InputJsonObject>(input.metadata || {}),
        campaignId: input.campaignId,
      },
    });

    this.logger.log({
      event: 'HTTP_MESSAGE_QUEUE_CREATED',
      messageId: messageQueue.id,
      channel: input.channel,
      recipient: input.recipient,
      status: 'PENDING',
    });

    const bullJobId = await this.dispatchToQueue(messageQueue.id, messageQueue.channel);

    this.logger.log({
      event: 'HTTP_MESSAGE_DISPATCHED_TO_QUEUE',
      messageId: messageQueue.id,
      bullJobId,
      channel: input.channel,
    });

    return {
      messageQueue,
      bullJobId,
    };
  }

  private async dispatchToQueue(messageQueueId: string, channel: string): Promise<string> {
    try {
      if (channel === MessageChannel.EMAIL) {
        const job: EmailQueueJob = {
          messageQueueId,
        };

        const bullJob = await this.emailQueue.addEmailJob(job);
        return bullJob.id;
      }

      if (channel === MessageChannel.SMS) {
        const job: SmsQueueJob = {
          messageQueueId,
        };

        const bullJob = await this.smsQueue.addSmsJob(job);
        return bullJob.id;
      }

      if (channel === 'PUSH') {
        const job: PushQueueJob = {
          messageQueueId,
        };

        const bullJob = await this.pushQueue.addPushJob(job);
        return bullJob.id;
      }

      throw new Error(`Unsupported channel: ${channel}`);
    } catch (error) {
      const err = error as Error;

      await this.prisma.messageQueue.update({
        where: { id: messageQueueId },
        data: {
          status: QueueStatus.FAILED,
          failedAt: new Date(),
          errorMessage: `Failed to dispatch to queue: ${err.message}`,
        },
      });

      this.logger.error(`Failed to dispatch message ${messageQueueId} to queue: ${err.message}`, err.stack);
      throw error;
    }
  }
}
