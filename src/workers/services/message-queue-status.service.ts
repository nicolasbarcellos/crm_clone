import { Injectable, Logger } from '@nestjs/common';
import { Prisma, QueueStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';

export interface MessageQueueStatusAdditionalData {
  completedAt?: Date;
  sesMessageId?: string;
  snsMessageId?: string;
  failedAt?: Date;
  errorMessage?: string;
  errorDetails?: Prisma.InputJsonValue;
  nextRetryAt?: Date;
  retryCount?: number;
}

@Injectable()
export class MessageQueueStatusService {
  private readonly logger = new Logger(MessageQueueStatusService.name);

  constructor(private readonly prisma: PrismaService) {}

  async updateStatus(
    messageQueueId: string,
    status: QueueStatus,
    additionalData?: MessageQueueStatusAdditionalData,
  ): Promise<void> {
    try {
      const data: Prisma.MessageQueueUpdateInput = { status };

      if (status === QueueStatus.PROCESSING) {
        data.processingAt = new Date();
      } else if (status === QueueStatus.COMPLETED) {
        data.completedAt = additionalData?.completedAt || new Date();

        if (additionalData?.sesMessageId) {
          data.sesMessageId = additionalData.sesMessageId;
        } else if (additionalData?.snsMessageId) {
          data.snsMessageId = additionalData.snsMessageId;
        }
      } else if (status === QueueStatus.FAILED) {
        data.failedAt = additionalData?.failedAt || new Date();

        if (additionalData?.errorMessage) {
          data.errorMessage = additionalData.errorMessage;
        }

        if (additionalData?.errorDetails) {
          data.errorDetails = additionalData.errorDetails;
        }
      } else if (status === QueueStatus.RETRYING) {
        if (additionalData?.nextRetryAt) {
          data.nextRetryAt = additionalData.nextRetryAt;
        }

        if (additionalData?.retryCount !== undefined) {
          data.retryCount = additionalData.retryCount;
        }
      }

      await this.prisma.messageQueue.update({
        where: { id: messageQueueId },
        data,
      });
    } catch (error) {
      this.logger.error(
        `Failed to update MessageQueue status for ${messageQueueId}: ${error.message}`,
        error.stack,
      );
    }
  }
}
