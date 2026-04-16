import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { CampaignType, MessageQueue } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { DynamicRateLimiterService } from '../../rate-limit-config/dynamic-rate-limiter.service';
import { MessageQueueStatusService } from '../services/message-queue-status.service';
import { BaseDeliveryWorker } from './base-delivery.worker';
import { firstValueFrom } from 'rxjs';
import { HttpChannelPayload } from '../../common/types/message-queue-payload.types';
import { FlowChannelDeliveryProgressService } from '../../flows/services/flow-channel-delivery-progress.service';

@Injectable()
export class PushWorker extends BaseDeliveryWorker<{ messageQueueId: string }> {
  constructor(
    private readonly httpService: HttpService,
    private readonly flowChannelDeliveryProgressService: FlowChannelDeliveryProgressService,
    configService: ConfigService,
    prisma: PrismaService,
    dynamicRateLimiterService: DynamicRateLimiterService,
    messageQueueStatusService: MessageQueueStatusService,
  ) {
    super(configService, prisma, dynamicRateLimiterService, messageQueueStatusService, {
      queueName: 'push',
      campaignType: CampaignType.PUSH,
      concurrency: 20,
      loggerContext: PushWorker.name,
    });
  }

  protected async sendMessage(messageQueue: MessageQueue): Promise<{ providerMessageId: string }> {
    const payload = messageQueue.payload as unknown as HttpChannelPayload;

    if (!payload.message || typeof payload.message !== 'string') {
      throw new Error('PUSH payload invalido: message e obrigatoria');
    }

    const roleId = this.extractRoleId(payload.body);
    if (!roleId) {
      throw new Error('PUSH payload invalido: roleId e obrigatorio no body');
    }

    const title = this.extractTitle(payload.body);
    if (!title) {
      throw new Error('PUSH payload invalido: title e obrigatorio para query param');
    }

    const envUrl = this.configService.get<string>('PUSH_API_URL');
    const url = envUrl || payload.url;

    if (!url) {
      throw new Error('PUSH payload invalido: url nao configurada (defina PUSH_API_URL no env)');
    }
    const secret = this.configService.get<string>('PUSH_API_SECRET');
    const apiKey = this.configService.get<string>('PUSH_API_KEY');

    const campaignName = this.extractCampaignName(messageQueue.metadata);
    const params: Record<string, string> = {
      title,
      content: payload.message,
      ...(secret ? { secret } : {}),
      ...(campaignName ? { campaign: campaignName } : {}),
    };

    const headers: Record<string, string> = {
      ...(apiKey ? { 'x-api-key': apiKey } : {}),
    };

    const requestPayload: Record<string, unknown> = { roleId };

    const response = await firstValueFrom(this.httpService.post(url, requestPayload, {
      params,
      headers,
      validateStatus: () => true,
    }));

    if (response.status < 200 || response.status >= 300) {
      throw new Error(`PUSH API retornou status ${response.status}`);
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

  private extractRoleId(body: unknown): string | undefined {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return undefined;
    }

    const roleId = (body as Record<string, unknown>).roleId;
    return typeof roleId === 'string' && roleId.length > 0 ? roleId : undefined;
  }

  private extractTitle(body: unknown): string | undefined {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return undefined;
    }

    const title = (body as Record<string, unknown>).title;
    return typeof title === 'string' && title.length > 0 ? title : undefined;
  }
}
