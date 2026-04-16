import { Injectable, Logger } from '@nestjs/common';
import { FlowExecutionStatus, MessageQueue } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { FlowExecutionQueue } from '../queues/flow-execution-queue';
import { resolveFlowStepsFromSnapshot } from '../utils/flow-execution-context.utils';

@Injectable()
export class FlowEmailDeliveryProgressService {
  private readonly logger = new Logger(FlowEmailDeliveryProgressService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly flowExecutionQueue: FlowExecutionQueue,
  ) {}

  async handleEmailDeliverySuccess(messageQueue: MessageQueue): Promise<void> {
    await this.createFlowMessageLog({
      messageQueue,
      status: 'SENT',
    });

    await this.advanceFlowExecutionAfterEmail(messageQueue.metadata);
  }

  async handleEmailDeliveryFailure(messageQueue: MessageQueue, errorMessage: string): Promise<void> {
    await this.createFlowMessageLog({
      messageQueue,
      status: 'FAILED',
      errorMessage,
    });
  }

  private async advanceFlowExecutionAfterEmail(metadata: unknown): Promise<void> {
    const flowExecutionId = this.extractFlowExecutionId(metadata);

    if (!flowExecutionId) {
      return;
    }

    const execution = await this.prisma.flowExecution.findUnique({
      where: { id: flowExecutionId },
      include: {
        snapshot: true,
      },
    });

    if (!execution) {
      this.logger.warn(`FlowExecution not found for email completion: ${flowExecutionId}`);
      return;
    }

    const flowSteps = resolveFlowStepsFromSnapshot(execution.snapshot?.steps);

    if (!flowSteps) {
      this.logger.warn(`FlowExecution ${flowExecutionId} has no valid snapshot.steps array`);
      return;
    }

    const nextStepIndex = execution.currentStepIndex + 1;

    if (nextStepIndex < flowSteps.length) {
      await this.prisma.flowExecution.update({
        where: { id: execution.id },
        data: {
          currentStepIndex: nextStepIndex,
          status: FlowExecutionStatus.RUNNING,
        },
      });

      await this.flowExecutionQueue.addFlowExecutionJob({ executionId: execution.id });
      return;
    }

    await this.prisma.flowExecution.update({
      where: { id: execution.id },
      data: {
        currentStepIndex: nextStepIndex,
        status: FlowExecutionStatus.COMPLETED,
      },
    });
  }

  private async createFlowMessageLog(params: {
    messageQueue: MessageQueue;
    status: 'SENT' | 'FAILED';
    errorMessage?: string;
  }): Promise<void> {
    const { messageQueue, status, errorMessage } = params;
    const flowExecutionId = this.extractFlowExecutionId(messageQueue.metadata);

    if (!flowExecutionId) {
      return;
    }

    const campaignId = await this.resolveCampaignIdForMessageLog(messageQueue.campaignId, flowExecutionId);

    if (!campaignId) {
      this.logger.warn(`Skipping MessageLog for flow execution ${flowExecutionId}: campaignId not found`);
      return;
    }

    try {
      await this.prisma.messageLog.create({
        data: {
          executionId: flowExecutionId,
          campaignId,
          recipient: messageQueue.recipient,
          channel: messageQueue.channel,
          templateId: messageQueue.templateId,
          status,
          errorMessage,
        },
      });
    } catch (logError) {
      const err = logError as Error;
      this.logger.error(
        `Failed to create MessageLog for flow execution ${flowExecutionId}: ${err.message}`,
        err.stack,
      );
    }
  }

  private async resolveCampaignIdForMessageLog(
    messageQueueCampaignId: string | null,
    flowExecutionId: string,
  ): Promise<string | null> {
    if (messageQueueCampaignId) {
      return messageQueueCampaignId;
    }

    const execution = await this.prisma.flowExecution.findUnique({
      where: { id: flowExecutionId },
      select: {
        campaignId: true,
      },
    });

    return execution?.campaignId ?? null;
  }

  private extractFlowExecutionId(metadata: unknown): string | null {
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
      return null;
    }

    const flowExecutionId = (metadata as { flowExecutionId?: unknown }).flowExecutionId;

    return typeof flowExecutionId === 'string' && flowExecutionId.length > 0 ? flowExecutionId : null;
  }
}
