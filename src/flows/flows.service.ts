import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../database/prisma/prisma.service';
import { FlowExecutionQueue } from './queues/flow-execution-queue';
import { CampaignFlow, CampaignFlowStatus, CampaignType, FlowExecutionStatus, Prisma } from '@prisma/client';
import { CreateFlowDto } from './dto/create-flow.dto';
import { FLOW_SORT_BY_FIELDS, QueryFlowDto } from './dto/query-flow.dto';
import { UpdateFlowDto } from './dto/update-flow.dto';
import { FlowStep } from './interfaces/flow-steps.interface';
import { parseFlowSteps } from './utils/flow-steps-parser';
import { toPrismaJson } from '../common/utils/prisma-json.utils';
import { AudiencesService } from '../audiences/audiences.service';

@Injectable()
export class FlowsService {
  private readonly logger = new Logger(FlowsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly flowExecutionQueue: FlowExecutionQueue,
    private readonly audiencesService: AudiencesService,
  ) {}

  async createFlow(createFlowDto: CreateFlowDto) {
    const {
      campaignId,
      audienceId,
      name,
      status = CampaignFlowStatus.INACTIVE,
      audienceMode,
      rules,
      steps,
    } = createFlowDto;

    if (campaignId) {
      const campaign = await this.prisma.campaign.findUnique({
        where: { id: campaignId },
        select: {
          id: true,
          type: true,
        },
      });

      if (!campaign) {
        throw new NotFoundException(`Campanha com ID ${campaignId} nao encontrada`);
      }

      if (campaign.type !== CampaignType.FLOW) {
        throw new BadRequestException('Apenas campanhas do tipo FLOW podem ser vinculadas a fluxos');
      }
    }

    if (audienceId) {
      const audience = await this.prisma.audience.findUnique({
        where: { id: audienceId },
        select: { id: true },
      });

      if (!audience) {
        throw new NotFoundException(`Audiencia com ID ${audienceId} nao encontrada`);
      }
    }

    const normalizedSteps = this.normalizeStepsForCreate(steps as unknown[]);
    const safeSteps = parseFlowSteps(normalizedSteps as unknown);
    const stepsJson = toPrismaJson<Prisma.InputJsonArray>(safeSteps);

    const flow = await this.prisma.campaignFlow.create({
      data: {
        ...(campaignId ? { campaignId } : {}),
        ...(audienceId ? { audienceId } : {}),
        name,
        status,
        ...(audienceMode !== undefined ? { audienceMode } : {}),
        ...(rules ? { rules: toPrismaJson<Prisma.InputJsonObject>(rules) } : {}),
        steps: stepsJson,
      },
    });

    if (audienceId) {
      void this.audiencesService.populateLeadsCache(audienceId);
    }

    return flow;
  }

  async findAll(query: QueryFlowDto) {
    const {
      page = 1,
      limit = 20,
      name,
      campaignId,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = query;

    const safeSortBy = FLOW_SORT_BY_FIELDS.includes(sortBy) ? sortBy : 'createdAt';

    const where: Prisma.CampaignFlowWhereInput = {
      ...(name ? { name: { contains: name } } : {}),
      ...(campaignId ? { campaignId } : {}),
    };

    const skip = (page - 1) * limit;

    const [flows, total] = await Promise.all([
      this.prisma.campaignFlow.findMany({
        where,
        skip,
        take: limit,
        orderBy: {
          [safeSortBy]: sortOrder,
        },
      }),
      this.prisma.campaignFlow.count({ where }),
    ]);

    return {
      data: flows,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string) {
    const flow = await this.prisma.campaignFlow.findUnique({
      where: { id },
      include: { campaign: true, audience: true },
    });

    if (!flow) {
      throw new NotFoundException(`Fluxo com ID ${id} nao encontrado`);
    }

    return flow;
  }

  async updateFlow(flowId: string, updateFlowDto: UpdateFlowDto) {
    const flow = await this.prisma.campaignFlow.findUnique({
      where: { id: flowId },
    });

    if (!flow) {
      throw new NotFoundException(`Fluxo com ID ${flowId} nao encontrado`);
    }

    if (updateFlowDto.audienceId) {
      const audience = await this.prisma.audience.findUnique({
        where: { id: updateFlowDto.audienceId },
        select: { id: true },
      });

      if (!audience) {
        throw new NotFoundException(`Audiencia com ID ${updateFlowDto.audienceId} nao encontrada`);
      }
    }

    if (updateFlowDto.status !== undefined) {
      this.applyFlowStatusTransition(flow, updateFlowDto.status);
    }

    const data: Prisma.CampaignFlowUncheckedUpdateInput = {
      ...(updateFlowDto.audienceId !== undefined ? { audienceId: updateFlowDto.audienceId } : {}),
      ...(updateFlowDto.name !== undefined ? { name: updateFlowDto.name } : {}),
      ...(updateFlowDto.status !== undefined ? { status: updateFlowDto.status } : {}),
      ...(updateFlowDto.audienceMode !== undefined ? { audienceMode: updateFlowDto.audienceMode } : {}),
      ...(updateFlowDto.rules !== undefined
        ? { rules: toPrismaJson<Prisma.InputJsonObject>(updateFlowDto.rules) }
        : {}),
    };

    if (updateFlowDto.steps !== undefined) {
      const normalizedSteps = this.normalizeStepsForUpdate(flow, updateFlowDto.steps as unknown[]);
      const safeSteps = parseFlowSteps(normalizedSteps as unknown);
      data.steps = toPrismaJson<Prisma.InputJsonArray>(safeSteps);
    }

    const updatedFlow = await this.prisma.campaignFlow.update({
      where: { id: flowId },
      data,
    });

    if (updateFlowDto.audienceId) {
      void this.audiencesService.populateLeadsCache(updateFlowDto.audienceId);
    }

    return updatedFlow;
  }

  private applyFlowStatusTransition(flow: CampaignFlow, newStatus: CampaignFlowStatus) {
    if (flow.status === CampaignFlowStatus.ARCHIVED) {
      throw new BadRequestException(`Fluxo ${flow.id} arquivado nao pode ter status alterado`);
    }

    if (newStatus === CampaignFlowStatus.ACTIVE) {
      const steps = parseFlowSteps(flow.steps);

      if (steps.length === 0) {
        throw new BadRequestException(`Fluxo ${flow.id} nao pode ser ativado sem steps`);
      }
    }
  }

  async attachFlowToCampaign(flowId: string, campaignId: string) {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
      select: {
        id: true,
        type: true,
      },
    });

    if (!campaign) {
      throw new NotFoundException(`Campanha com ID ${campaignId} nao encontrada`);
    }

    if (campaign.type !== CampaignType.FLOW) {
      throw new BadRequestException('Apenas campanhas do tipo FLOW podem ser vinculadas a fluxos');
    }

    try {
      return await this.prisma.campaignFlow.update({
        where: { id: flowId },
        data: { campaignId },
      });
    } catch (error) {
      if (error.code === 'P2025') {
        throw new NotFoundException(`Fluxo com ID ${flowId} nao encontrado`);
      }

      throw error;
    }
  }

  async startFlow(flowId: string, recipient: string, context: Record<string, unknown> = {}) {
    this.logger.log(`Starting flow ${flowId} for recipient ${recipient}`);

    const flow = await this.prisma.campaignFlow.findUnique({
      where: { id: flowId },
    });

    if (!flow) {
      throw new NotFoundException(`Fluxo com ID ${flowId} nao encontrado`);
    }

    const steps = parseFlowSteps(flow.steps);

    if (!steps || steps.length === 0) {
      throw new BadRequestException(`Fluxo ${flowId} nao possui steps definidos`);
    }

    const contextJson = toPrismaJson<Prisma.InputJsonObject>(context);

    const execution = await this.prisma.flowExecution.create({
      data: {
        flowId,
        recipient,
        status: FlowExecutionStatus.RUNNING,
        currentStepIndex: 0,
        contextData: contextJson,
      },
    });

    this.logger.log({
      event: 'FLOW_EXECUTION_CREATED',
      executionId: execution.id,
      flowId,
      recipient,
      status: 'RUNNING',
      stepCount: steps.length,
    });

    await this.flowExecutionQueue.addFlowExecutionJob({
      executionId: execution.id,
    });

    return execution;
  }

  async getExecution(executionId: string) {
    const execution = await this.prisma.flowExecution.findUnique({
      where: { id: executionId },
      include: {
        flow: true,
      },
    });

    if (!execution) {
      throw new NotFoundException(`Execucao de fluxo com ID ${executionId} nao encontrada`);
    }

    return execution;
  }

  async pauseExecution(executionId: string) {
    const execution = await this.prisma.flowExecution.update({
      where: { id: executionId },
      data: { status: FlowExecutionStatus.PAUSED },
    });

    this.logger.log(`Paused flow execution ${executionId}`);

    return execution;
  }

  async resumeExecution(executionId: string) {
    const execution = await this.prisma.flowExecution.update({
      where: { id: executionId },
      data: { status: FlowExecutionStatus.RUNNING },
    });

    this.logger.log(`Resumed flow execution ${executionId}`);

    await this.flowExecutionQueue.addFlowExecutionJob({
      executionId: execution.id,
    });

    return execution;
  }

  async cancelExecution(executionId: string) {
    const execution = await this.prisma.flowExecution.update({
      where: { id: executionId },
      data: { status: FlowExecutionStatus.FAILED },
    });

    this.logger.log(`Cancelled flow execution ${executionId}`);

    return execution;
  }

  private normalizeStepsForUpdate(flow: CampaignFlow, incomingSteps: unknown[]): FlowStep[] {
    const existingSteps = parseFlowSteps(flow.steps);
    const existingStepIds = new Set(existingSteps.map((step) => step.id));
    const seenStepIds = new Set<string>();

    return incomingSteps.map((rawStep, index) => {
      if (typeof rawStep !== 'object' || rawStep === null) {
        throw new BadRequestException(`Step de fluxo invalido no indice ${index}`);
      }

      const step = { ...(rawStep as Record<string, unknown>) };
      const rawId = step.id;

      if (rawId !== undefined) {
        if (typeof rawId !== 'string' || rawId.length === 0) {
          throw new BadRequestException(`Step id invalido no indice ${index}`);
        }

        if (!existingStepIds.has(rawId)) {
          throw new BadRequestException(`Step id ${rawId} nao existe no fluxo ${flow.id}`);
        }

        if (seenStepIds.has(rawId)) {
          throw new BadRequestException(`Step id duplicado no payload: ${rawId}`);
        }

        seenStepIds.add(rawId);
      } else {
        step.id = randomUUID();
      }

      return step as unknown as FlowStep;
    });
  }

  private normalizeStepsForCreate(incomingSteps: unknown[]): FlowStep[] {
    const seenStepIds = new Set<string>();

    return incomingSteps.map((rawStep, index) => {
      if (typeof rawStep !== 'object' || rawStep === null) {
        throw new BadRequestException(`Step de fluxo invalido no indice ${index}`);
      }

      const step = { ...(rawStep as Record<string, unknown>) };
      const rawId = step.id;

      if (rawId !== undefined) {
        if (typeof rawId !== 'string' || rawId.length === 0) {
          throw new BadRequestException(`Step id invalido no indice ${index}`);
        }

        if (seenStepIds.has(rawId)) {
          throw new BadRequestException(`Step id duplicado no payload: ${rawId}`);
        }

        seenStepIds.add(rawId);
      } else {
        const generatedId = randomUUID();
        step.id = generatedId;
        seenStepIds.add(generatedId);
      }

      return step as unknown as FlowStep;
    });
  }
}
