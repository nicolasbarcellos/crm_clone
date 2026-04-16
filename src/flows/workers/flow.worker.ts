import { Injectable, Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { HttpService } from '@nestjs/axios';
import { FlowExecutionJob } from '../queues/flow-queue';
import { PrismaService } from '../../database/prisma/prisma.service';
import { MessageChannel as AppMessageChannel } from '../../api/messages/dto/send-message.dto';
import { MessageDispatchService } from '../../api/messages/services/message-dispatch.service';
import { FlowStep } from '../interfaces/flow-steps.interface';
import {
  CampaignType,
  FlowExecutionStatus,
  Prisma,
} from '@prisma/client';
import {
  isDelayStep,
  isSendEmailStep,
  isSendSmsStep,
  isSendPushStep,
  isWebhookStep,
} from '../utils/flow-type-guards';
import { parseFlowSteps } from '../utils/flow-steps-parser';
import {
  parseFlowExecutionContext,
  resolveFlowStepsFromSnapshot,
} from '../utils/flow-execution-context.utils';
import { firstValueFrom } from 'rxjs';
import { FlowExecutionQueue } from '../queues/flow-execution-queue';
import { PlayersDatabaseService } from '../../integrations/players/players-database.service';

@Processor('flow-execution')
@Injectable()
export class FlowProcessor extends WorkerHost {
  private readonly logger = new Logger(FlowProcessor.name);

  constructor(
    private readonly httpService: HttpService,
    private readonly prisma: PrismaService,
    private readonly messageDispatchService: MessageDispatchService,
    private readonly playersDatabaseService: PlayersDatabaseService,
    private readonly flowExecutionQueue: FlowExecutionQueue,
  ) {
    super();
  }

  async process(job: Job<FlowExecutionJob>) {
    const { executionId } = job.data;

    if (!executionId) {
      throw new Error('Execution ID is required');
    }

    const execution = await this.prisma.flowExecution.findUnique({
      where: { id: executionId },
      include: {
        flow: true,
        snapshot: true,
        campaign: true,
      },
    });

    if (!execution) {
      throw new Error(`FlowExecution record not found: ${executionId}`);
    }

    if (execution.status !== FlowExecutionStatus.RUNNING) {
      this.logger.warn(`Execution ${executionId} is not RUNNING (status: ${execution.status}), skipping`);
      return { skipped: true, reason: `status is ${execution.status}` };
    }

    const snapshotSteps = resolveFlowStepsFromSnapshot(execution.snapshot?.steps);
    const sourceSteps = snapshotSteps ?? execution.flow?.steps;

    if (!sourceSteps) {
      await this.markExecutionFailed(
        executionId,
        'No flow steps available for execution',
        execution.contextData,
      );
      throw new Error('No flow steps available for execution');
    }

    const steps = parseFlowSteps(sourceSteps);
    const currentStepIndex = execution.currentStepIndex;

    if (currentStepIndex >= steps.length) {
      this.logger.log(
        `Execution ${executionId} reached end of flow (index: ${currentStepIndex}, steps: ${steps.length})`,
      );
      await this.markExecutionCompleted(executionId);
      return {
        success: true,
        executionId,
        completed: true,
      };
    }

    const currentStep = steps[currentStepIndex];
    const isDelayCurrentStep = isDelayStep(currentStep);

    if (!isDelayCurrentStep) {
      const audienceRules = execution.snapshot?.audienceRules;
      if (audienceRules && execution.playerId !== null && execution.playerId !== undefined) {
        const isEligible = await this.playersDatabaseService.checkPlayerEligibility(
          execution.playerId,
          audienceRules,
        );
        if (!isEligible) {
          this.logger.log({
            event: 'FLOW_EXECUTION_SKIPPED',
            executionId,
            reason: 'player no longer matches audience rules',
            playerId: execution.playerId,
            stepIndex: execution.currentStepIndex,
          });
          await this.markExecutionSkipped(executionId);
          return { skipped: true, reason: 'player no longer matches audience rules' };
        }
      }
    }

    this.logger.log({
      event: 'PROCESSING_STEP',
      executionId,
      stepIndex: currentStepIndex,
      stepType: currentStep.type,
      stepName: currentStep.name,
    });

    try {
      const shouldScheduleNext = await this.executeStep(execution, currentStep);

      if (shouldScheduleNext) {
        await this.scheduleNextStep(execution, steps, currentStepIndex, currentStep);
      }

      return { success: true, executionId, stepIndex: currentStepIndex };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown flow execution error';

      this.logger.error(
        `Failed to execute step ${currentStepIndex} for execution ${executionId}: ${errorMessage}`,
        error instanceof Error ? error.stack : undefined,
      );

      await this.markExecutionFailed(executionId, errorMessage, execution.contextData);
      throw error;
    }
  }

  private async executeStep(execution: FlowExecutionWithFlow, step: FlowStep): Promise<boolean> {
    const contextData = parseFlowExecutionContext(execution.contextData);

    if (isSendEmailStep(step)) {
      await this.enqueueEmailStep(execution, step.templateId, contextData);
      return false;
    }

    if (isSendSmsStep(step)) {
      const variableMap = this.buildFlowVariableMap(execution, contextData);
      const renderedMessage = this.renderTemplateString(step.message, variableMap);
      const smsRecipient = this.extractSmsRecipient(variableMap);

      await this.messageDispatchService.dispatchHttpMessage({
        channel: CampaignType.SMS,
        recipient: smsRecipient,
        message: renderedMessage,
        metadata: {
          flowExecutionId: execution.id,
          flowId: execution.flowId,
          ...(execution.campaign?.name ? { campaignName: execution.campaign.name } : {}),
        },
        campaignId: execution.campaignId,
      });
      return false;
    }

    if (isSendPushStep(step)) {
      const variableMap = this.buildFlowVariableMap(execution, contextData);
      const renderedMessage = this.renderTemplateString(step.message, variableMap);
      const renderedTitle = this.renderTemplateString(step.title, variableMap);
      const pushRoleId = this.extractPushRoleId(variableMap);

      await this.messageDispatchService.dispatchHttpMessage({
        channel: CampaignType.PUSH,
        recipient: execution.recipient,
        message: renderedMessage,
        body: {
          title: renderedTitle,
          roleId: pushRoleId,
        },
        metadata: {
          flowExecutionId: execution.id,
          flowId: execution.flowId,
          ...(execution.campaign?.name ? { campaignName: execution.campaign.name } : {}),
        },
        campaignId: execution.campaignId,
      });
      return false;
    }

    if (isDelayStep(step)) {
      this.logger.log(`Delay step executed, will wait ${step.durationInMinutes} minutes`);
      return true;
    }

    if (isWebhookStep(step)) {
      await firstValueFrom(
        this.httpService.post(step.integrationUrl, {
          recipient: execution.recipient,
          contextData,
          executionId: execution.id,
          flowId: execution.flowId,
          step,
        }),
      );
      return true;
    }

    throw new Error(`Unknown step type: ${String((step as { type?: unknown }).type)}`);
  }

  private async scheduleNextStep(
    execution: FlowExecutionWithFlow,
    steps: FlowStep[],
    currentStepIndex: number,
    currentStep: FlowStep,
  ) {
    const nextStepIndex = currentStepIndex + 1;

    if (nextStepIndex >= steps.length) {
      await this.markExecutionCompleted(execution.id);
      return;
    }

    const nextStep = steps[nextStepIndex];

    let delay = 0;

    if (isDelayStep(currentStep)) {
      delay = currentStep.durationInMinutes * 60 * 1000;
    }

    await this.prisma.flowExecution.update({
      where: { id: execution.id },
      data: {
        currentStepIndex: nextStepIndex,
        status: FlowExecutionStatus.RUNNING,
      },
    });

    await this.flowExecutionQueue.addFlowExecutionJob({ executionId: execution.id }, { delay });

    this.logger.log({
      event: 'NEXT_STEP_SCHEDULED',
      executionId: execution.id,
      nextStepIndex,
      nextStepType: nextStep.type,
      delay,
    });
  }

  private async enqueueEmailStep(
    execution: FlowExecutionWithFlow,
    templateId: string,
    variables: Record<string, unknown>,
  ) {
    const { messageQueue } = await this.messageDispatchService.dispatchFromTemplate({
      channel: AppMessageChannel.EMAIL,
      recipient: execution.recipient,
      templateId,
      variables,
      metadata: {
        flowExecutionId: execution.id,
        flowId: execution.flowId,
        campaignId: execution.campaignId,
      },
      campaignId: execution.campaignId,
    });

    this.logger.log({
      event: 'FLOW_EMAIL_JOB_ENQUEUED',
      executionId: execution.id,
      messageQueueId: messageQueue.id,
      channel: AppMessageChannel.EMAIL,
      templateId,
    });
  }

  private buildFlowVariableMap(
    execution: FlowExecutionWithFlow,
    contextData: Record<string, unknown>,
  ): Record<string, unknown> {
    return {
      ...contextData,
      flowExecutionId: execution.id,
      flowId: execution.flowId,
      campaignId: execution.campaignId,
      recipient: execution.recipient,
      playerId: execution.playerId,
    };
  }

  private renderTemplateString(template: string, variables: Record<string, unknown>): string {
    return template.replace(/\{\{\s*([^{}\s]+)\s*\}\}/g, (_match, key: string) => {
      const resolved = this.resolveVariableValue(variables, key);
      return resolved === undefined || resolved === null ? '' : String(resolved);
    });
  }

  private resolveVariableValue(variables: Record<string, unknown>, path: string): unknown {
    const segments = path.split('.');
    let current: unknown = variables;

    for (const segment of segments) {
      if (!current || typeof current !== 'object' || Array.isArray(current)) {
        return undefined;
      }

      current = (current as Record<string, unknown>)[segment];
    }

    return current;
  }

  private extractSmsRecipient(variables: Record<string, unknown>): string {
    const phoneP = this.resolveVariableValue(variables, 'phoneP');

    if (typeof phoneP === 'string' && phoneP.trim().length > 0) {
      return phoneP.trim();
    }

    if (typeof phoneP === 'number') {
      return String(phoneP);
    }

    throw new Error('SMS step requires context.phoneP');
  }

  private extractPushRoleId(variables: Record<string, unknown>): string {
    const playerIdP = this.resolveVariableValue(variables, 'playerIdP');

    if (typeof playerIdP === 'string' && playerIdP.trim().length > 0) {
      return playerIdP.trim();
    }

    if (typeof playerIdP === 'number') {
      return String(playerIdP);
    }

    throw new Error('PUSH step requires context.playerIdP');
  }

  private async markExecutionCompleted(executionId: string) {
    await this.prisma.flowExecution.update({
      where: { id: executionId },
      data: { status: FlowExecutionStatus.COMPLETED },
    });

    this.logger.log({
      event: 'FLOW_EXECUTION_COMPLETED',
      executionId,
    });
  }

  private async markExecutionSkipped(executionId: string) {
    await this.prisma.flowExecution.update({
      where: { id: executionId },
      data: { status: FlowExecutionStatus.SKIPPED },
    });

    this.logger.log({
      event: 'FLOW_EXECUTION_SKIPPED',
      executionId,
    });
  }

  private async markExecutionFailed(
    executionId: string,
    errorMessage: string,
    previousContextData: Prisma.JsonValue | null,
  ) {
    const contextData = parseFlowExecutionContext(previousContextData);

    await this.prisma.flowExecution.update({
      where: { id: executionId },
      data: {
        status: FlowExecutionStatus.FAILED,
        contextData: {
          ...contextData,
          flowError: {
            message: errorMessage,
            timestamp: new Date().toISOString(),
          },
        } as Prisma.InputJsonObject,
      },
    });

    this.logger.error({
      event: 'FLOW_EXECUTION_FAILED',
      executionId,
      errorMessage,
    });
  }

}

type FlowExecutionWithFlow = Prisma.FlowExecutionGetPayload<{
  include: {
    flow: true;
    snapshot: true;
    campaign: true;
  };
}>;
