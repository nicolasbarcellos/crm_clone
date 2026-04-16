import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { CampaignType, MessageQueue } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { DynamicRateLimiterService } from '../../rate-limit-config/dynamic-rate-limiter.service';
import { MessageQueueStatusService } from '../services/message-queue-status.service';
import { BaseDeliveryWorker } from './base-delivery.worker';
import { firstValueFrom } from 'rxjs';
import { HttpChannelPayload, RenderedContentPayload } from '../../common/types/message-queue-payload.types';
import { FlowChannelDeliveryProgressService } from '../../flows/services/flow-channel-delivery-progress.service';

@Injectable()
export class SmsWorker extends BaseDeliveryWorker<{ messageQueueId: string }> {
  constructor(
    private readonly httpService: HttpService,
    private readonly flowChannelDeliveryProgressService: FlowChannelDeliveryProgressService,
    configService: ConfigService,
    prisma: PrismaService,
    dynamicRateLimiterService: DynamicRateLimiterService,
    messageQueueStatusService: MessageQueueStatusService,
  ) {
    super(configService, prisma, dynamicRateLimiterService, messageQueueStatusService, {
      queueName: 'sms',
      campaignType: CampaignType.SMS,
      concurrency: 5,
      loggerContext: SmsWorker.name,
    });
  }

  protected async sendMessage(messageQueue: MessageQueue): Promise<{ providerMessageId: string }> {
    const raw = messageQueue.payload as unknown as Record<string, unknown>;
    const isTemplated = raw.renderedContent !== undefined;

    const message = isTemplated
      ? (raw.renderedContent as RenderedContentPayload)?.text
      : (raw as unknown as HttpChannelPayload).message;

    const payloadUrl = isTemplated ? undefined : (raw as unknown as HttpChannelPayload).url;

    if (!message || typeof message !== 'string') {
      throw new Error('SMS payload invalido: message e obrigatoria');
    }

    const envUrl = this.configService.get<string>('SMS_API_URL');
    const url = envUrl || payloadUrl;

    if (!url) {
      throw new Error('SMS payload invalido: url nao configurada (defina SMS_API_URL no env)');
    }
    const secret = this.configService.get<string>('SMS_API_SECRET');
    const apiKey = this.configService.get<string>('SMS_API_KEY');

    const requestPayload = { to: messageQueue.recipient };

    const campaignName = this.extractCampaignName(messageQueue.metadata);
    const params: Record<string, string> = {
      mensagem: message,
      ...(secret ? { secret } : {}),
      ...(campaignName ? { campaign: campaignName } : {}),
    };

    const headers: Record<string, string> = {
      ...(apiKey ? { 'x-api-key': apiKey } : {}),
    };

    const response = await firstValueFrom(this.httpService.post(url, requestPayload, {
      params,
      headers,
      validateStatus: () => true,
    }));

    if (response.status < 200 || response.status >= 300) {
      throw new Error(`SMS API retornou status ${response.status}`);
    }

    const providerMessageId = response.data?.messageId
      ?? response.data?.id
      ?? String(messageQueue.id);

    return { providerMessageId: String(providerMessageId) };
  }

  protected getCompletedStatusData(providerMessageId: string) {
    return {
      completedAt: new Date(),
      snsMessageId: providerMessageId,
    };
  }

  protected async onDeliverySuccess(messageQueue: MessageQueue): Promise<void> {
    await this.flowChannelDeliveryProgressService.handleDeliverySuccess(messageQueue);
  }

  protected async onDeliveryFailure(
    messageQueue: MessageQueue,
    error: { message: string },
  ): Promise<void> {
    await this.flowChannelDeliveryProgressService.handleDeliveryFailure(messageQueue, error.message);
  }

  private extractCampaignName(metadata: unknown): string | undefined {
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
      return undefined;
    }

    const campaignName = (metadata as Record<string, unknown>).campaignName;
    return typeof campaignName === 'string' && campaignName.length > 0 ? campaignName : undefined;
  }
}
