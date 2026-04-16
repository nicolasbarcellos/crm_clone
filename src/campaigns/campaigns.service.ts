import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Campaign, CampaignFlowAudienceMode, CampaignStatus, CampaignType, FlowExecutionStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma/prisma.service';
import { CreateCampaignDto } from './dto/create-campaign.dto';
import { CAMPAIGN_SORT_BY_FIELDS, QueryCampaignDto } from './dto/query-campaign.dto';
import { CampaignActivationStatusDto, UpdateCampaignDto } from './dto/update-campaign.dto';
import { toOptionalPrismaJson, toPrismaJson } from '../common/utils/prisma-json.utils';
import { isPrismaUniqueConstraintError } from '../common/utils/prisma-error.utils';
import { parseFlowSteps } from '../flows/utils/flow-steps-parser';
import { PlayersDatabaseService } from '../integrations/players/players-database.service';

@Injectable()
export class CampaignsService {
  private readonly logger = new Logger(CampaignsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly playersDatabaseService: PlayersDatabaseService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async checkScheduledCampaigns() {
    const scheduledCampaigns = await this.prisma.campaign.findMany({
      where: {
        status: {
          in: [CampaignStatus.DRAFT, CampaignStatus.SCHEDULED],
        },
        scheduledAt: {
          not: null,
          lte: new Date(),
        },
      },
      select: {
        id: true,
      },
    });

    let startedCount = 0;

    for (const campaign of scheduledCampaigns) {
      try {
        await this.startCampaign(campaign.id);
        startedCount += 1;
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        this.logger.error(`Failed to auto-start scheduled campaign ${campaign.id}: ${errorMessage}`);
      }
    }

    this.logger.log(`Scheduled campaigns scan completed: ${startedCount} started`);
  }

  async create(createCampaignDto: CreateCampaignDto) {
    try {
      const messageText = this.normalizeMessageText(createCampaignDto.messageText);

      this.validateCreateRules(createCampaignDto, messageText);

      const data: Prisma.CampaignUncheckedCreateInput = {
        name: createCampaignDto.name,
        type: createCampaignDto.type,
        status: CampaignStatus.DRAFT,
        ...(createCampaignDto.externalId !== undefined ? { externalId: createCampaignDto.externalId } : {}),
        ...(createCampaignDto.templateId !== undefined ? { templateId: createCampaignDto.templateId } : {}),
        ...(messageText !== undefined ? { messageText } : {}),
        ...(createCampaignDto.scheduledAt !== undefined ? { scheduledAt: new Date(createCampaignDto.scheduledAt) } : {}),
        ...(createCampaignDto.recurrenceRule !== undefined ? { recurrenceRule: createCampaignDto.recurrenceRule } : {}),
        ...(createCampaignDto.maxOccurrences !== undefined ? { maxOccurrences: createCampaignDto.maxOccurrences } : {}),
        ...(createCampaignDto.metadata !== undefined ? { metadata: this.toJsonValue(createCampaignDto.metadata) } : {}),
      };

      const campaign = await this.prisma.campaign.create({
        data,
      });

      return this.toCampaignResponse(campaign);
    } catch (error) {
      if (isPrismaUniqueConstraintError(error)) {
        throw new ConflictException('Ja existe uma campanha com este externalId');
      }

      throw error;
    }
  }

  async findAll(query: QueryCampaignDto) {
    const {
      page = 1,
      limit = 20,
      name,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = query;

    const safeSortBy = CAMPAIGN_SORT_BY_FIELDS.includes(sortBy) ? sortBy : 'createdAt';

    const where: Prisma.CampaignWhereInput = {
      ...(name ? { name: { contains: name } } : {}),
    };

    const skip = (page - 1) * limit;

    const [campaigns, total] = await Promise.all([
      this.prisma.campaign.findMany({
        where,
        skip,
        take: limit,
        orderBy: {
          [safeSortBy]: sortOrder,
        },
        include: {
          flows: {
            select: {
              name: true,
              status: true,
              steps: true,
            },
          },
        },
      }),
      this.prisma.campaign.count({ where }),
    ]);

    return {
      data: campaigns.map((campaign) => {
        const { flows, ...campaignWithoutFlows } = campaign;

        return {
          ...this.toCampaignResponse(campaignWithoutFlows),
          flows: flows.map((flow) => ({
            name: flow.name,
            status: flow.status,
            stepsCount: this.getFlowStepsCount(flow.steps),
          })),
        };
      }),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string) {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id },
      include: {
        flows: true,
      },
    });

    if (!campaign) {
      throw new NotFoundException(`Campanha com ID ${id} nao encontrada`);
    }

    return this.toCampaignResponse(campaign);
  }

  async update(id: string, updateCampaignDto: UpdateCampaignDto) {
    const { status, ...updatableFields } = updateCampaignDto;
    const existingCampaign = await this.ensureCampaignExists(id);
    const updatedMessageText = updatableFields.messageText !== undefined
      ? this.normalizeMessageText(updatableFields.messageText)
      : this.normalizeMessageText(existingCampaign.messageText);
    const effectiveTemplateId = updatableFields.templateId !== undefined
      ? updatableFields.templateId
      : existingCampaign.templateId;

    if (existingCampaign.type === CampaignType.FLOW && updatableFields.templateId !== undefined) {
      throw new BadRequestException(
        'Campanhas de fluxo nao aceitam templateId direto. O template deve ser configurado nas etapas do fluxo',
      );
    }

    this.validateUpdateRules(
      existingCampaign.type,
      updatableFields,
      effectiveTemplateId,
      updatedMessageText,
    );

    const data: Prisma.CampaignUncheckedUpdateInput = {
      ...(updatableFields.externalId !== undefined ? { externalId: updatableFields.externalId } : {}),
      ...(updatableFields.name !== undefined ? { name: updatableFields.name } : {}),
      ...(updatableFields.templateId !== undefined ? { templateId: updatableFields.templateId } : {}),
      ...(updatableFields.messageText !== undefined ? { messageText: updatedMessageText } : {}),
      ...(updatableFields.scheduledAt !== undefined ? { scheduledAt: new Date(updatableFields.scheduledAt) } : {}),
      ...(updatableFields.recurrenceRule !== undefined ? { recurrenceRule: updatableFields.recurrenceRule } : {}),
      ...(updatableFields.maxOccurrences !== undefined ? { maxOccurrences: updatableFields.maxOccurrences } : {}),
      ...(updatableFields.metadata !== undefined ? { metadata: this.toJsonValue(updatableFields.metadata) } : {}),
    };

    try {
      const updatedCampaign = await this.prisma.campaign.update({
        where: { id },
        data,
      });

      const resolvedCampaign = await this.applyActivationStatusIfRequested(updatedCampaign.id, status);
      return this.toCampaignResponse(resolvedCampaign);
    } catch (error) {
      if (isPrismaUniqueConstraintError(error)) {
        throw new ConflictException('Ja existe uma campanha com este externalId');
      }

      throw error;
    }
  }

  async remove(id: string) {
    const campaign = await this.ensureCampaignExists(id);

    if (campaign.status === CampaignStatus.RUNNING) {
      throw new ConflictException('Campanhas em execucao nao podem ser removidas');
    }

    await this.prisma.campaign.delete({
      where: { id },
    });
  }

  async startCampaign(id: string) {
    const updatedCampaign = await this.startCampaignInternal(id);

    return {
      message: 'Campanha iniciada com sucesso',
      campaign: this.toCampaignResponse(updatedCampaign),
    };
  }

  async pauseCampaign(id: string) {
    await this.ensureCampaignExists(id);

    const campaign = await this.prisma.campaign.update({
      where: { id },
      data: {
        status: CampaignStatus.PAUSED,
      },
    });

    return this.toCampaignResponse(campaign);
  }

  private async applyActivationStatusIfRequested(
    campaignId: string,
    status?: CampaignActivationStatusDto,
  ): Promise<Campaign> {
    if (status === undefined) {
      return await this.ensureCampaignExists(campaignId);
    }

    const campaign = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
      include: {
        flows: {
          include: {
            audience: true,
          },
        },
      },
    });

    if (!campaign) {
      throw new NotFoundException(`Campanha com ID ${campaignId} nao encontrada`);
    }

    if (status === CampaignActivationStatusDto.INACTIVE) {
      if (
        campaign.status === CampaignStatus.RUNNING
        || campaign.status === CampaignStatus.SENDING
        || campaign.status === CampaignStatus.SCHEDULED
      ) {
        return await this.prisma.campaign.update({
          where: { id: campaign.id },
          data: { status: CampaignStatus.PAUSED },
        });
      }

      return campaign;
    }

    if (campaign.status === CampaignStatus.COMPLETED || campaign.status === CampaignStatus.FAILED) {
      throw new BadRequestException('Campanhas finalizadas ou com falha nao podem ser ativadas novamente por este endpoint');
    }

    if (campaign.type === CampaignType.FLOW && campaign.flows.length === 0) {
      throw new BadRequestException('Campanha FLOW deve ter ao menos um flow vinculado');
    }

    if (campaign.type === CampaignType.FLOW && !campaign.flows.some((flow) => !!flow.audience)) {
      throw new BadRequestException('Campanha FLOW deve ter ao menos um flow com audiencia vinculada');
    }

    if (campaign.status === CampaignStatus.RUNNING || campaign.status === CampaignStatus.SENDING) {
      return campaign;
    }

    const now = new Date();
    if (campaign.scheduledAt && campaign.scheduledAt > now) {
      return await this.prisma.campaign.update({
        where: { id: campaign.id },
        data: { status: CampaignStatus.SCHEDULED },
      });
    }

    return await this.startCampaignInternal(campaign.id);
  }

  private async startCampaignInternal(id: string): Promise<Campaign> {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id },
      include: {
        flows: {
          include: {
            audience: true,
          },
        },
      },
    });

    if (!campaign) {
      throw new NotFoundException(`Campanha com ID ${id} nao encontrada`);
    }

    if (campaign.status === CampaignStatus.RUNNING || campaign.status === CampaignStatus.COMPLETED) {
      throw new BadRequestException('A campanha nao pode ser iniciada porque ja esta RUNNING ou COMPLETED');
    }

    if (campaign.type === CampaignType.FLOW && campaign.flows.length === 0) {
      throw new BadRequestException('Campanha FLOW deve ter ao menos um flow vinculado');
    }

    if (campaign.type === CampaignType.FLOW && !campaign.flows.some((flow) => !!flow.audience)) {
      throw new BadRequestException('Campanha FLOW deve ter ao menos um flow com audiencia vinculada');
    }

    const started = await this.prisma.$transaction(async (tx) => {
      const flowSnapshotByFlowId = new Map<string, string>();

      for (const flow of campaign.flows) {
        const snapshot = await tx.flowSnapshot.create({
          data: {
            flowId: flow.id,
            audienceId: flow.audienceId ?? null,
            steps: toPrismaJson<Prisma.InputJsonArray>(parseFlowSteps(flow.steps)),
            ...(flow.audience?.rules
              ? { audienceRules: toPrismaJson<Prisma.InputJsonObject>(flow.audience.rules as Prisma.InputJsonObject) }
              : {}),
          },
        });
        flowSnapshotByFlowId.set(flow.id, snapshot.id);
      }

      for (const flow of campaign.flows) {
        if (flow.audienceMode !== CampaignFlowAudienceMode.FORWARD_ONLY || !flow.audience) {
          continue;
        }

        try {
          const matchedPlayerIdsRaw = await this.playersDatabaseService.getPlayersFromAudienceRules(flow.audience.rules);
          const matchedPlayerIds = this.normalizePlayerIds(matchedPlayerIdsRaw);
          if (matchedPlayerIds.length === 0) {
            continue;
          }

          const flowSnapshotId = flowSnapshotByFlowId.get(flow.id);
          if (!flowSnapshotId) {
            continue;
          }

          await tx.flowExecution.createMany({
            data: matchedPlayerIds.map((playerId) => ({
              snapshotId: flowSnapshotId,
              campaignId: campaign.id,
              flowId: flow.id,
              playerId,
              recipient: '',
              currentStepIndex: 0,
              status: FlowExecutionStatus.SKIPPED,
              contextData: Prisma.DbNull,
            })),
            skipDuplicates: true,
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          this.logger.error(`Falha ao buscar players para FORWARD_ONLY flow ${flow.id}: ${message}. Ignorando burn.`);
          continue;
        }
      }

      return await tx.campaign.update({
        where: { id: campaign.id },
        data: {
          status: CampaignStatus.RUNNING,
          startedAt: new Date(),
        },
      });
    });

    return started;
  }

  private toCampaignResponse<T extends { status: CampaignStatus }>(campaign: T): Omit<T, 'status'> & { status: 'ATIVA' | 'INATIVA' } {
    const { status, ...rest } = campaign;
    return {
      ...(rest as Omit<T, 'status'>),
      status: this.toFrontendStatus(status),
    };
  }

  private toFrontendStatus(status: CampaignStatus): 'ATIVA' | 'INATIVA' {
    return status === CampaignStatus.SCHEDULED
      || status === CampaignStatus.RUNNING
      || status === CampaignStatus.SENDING
      ? 'ATIVA'
      : 'INATIVA';
  }

  private async ensureCampaignExists(id: string) {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id },
    });

    if (!campaign) {
      throw new NotFoundException(`Campanha com ID ${id} nao encontrada`);
    }

    return campaign;
  }

  private toJsonValue(value: unknown): Prisma.InputJsonValue | undefined {
    return toOptionalPrismaJson(value);
  }

  private getFlowStepsCount(steps: Prisma.JsonValue): number {
    return Array.isArray(steps) ? steps.length : 0;
  }

  private normalizeMessageText(messageText?: string | null): string | undefined {
    if (messageText === undefined || messageText === null) {
      return undefined;
    }

    const normalized = messageText.trim();
    return normalized.length > 0 ? normalized : undefined;
  }

  private normalizePlayerIds(playerIds: Array<string | number>): number[] {
    return [...new Set(playerIds
      .map((playerId) => this.toNumericPlayerId(playerId))
      .filter((playerId): playerId is number => playerId !== null))];
  }

  private toNumericPlayerId(playerId: string | number): number | null {
    if (typeof playerId === 'number') {
      return Number.isInteger(playerId) ? playerId : null;
    }

    const normalized = Number(playerId);
    return Number.isInteger(normalized) ? normalized : null;
  }

  private validateCreateRules(dto: CreateCampaignDto, messageText?: string): void {
    if (dto.type !== CampaignType.FLOW && dto.recurrenceRule !== undefined) {
      throw new BadRequestException('recurrenceRule e permitido apenas para campanhas FLOW');
    }

    if (dto.type !== CampaignType.FLOW && dto.maxOccurrences !== undefined) {
      throw new BadRequestException('maxOccurrences e permitido apenas para campanhas FLOW');
    }

    if (dto.type === CampaignType.FLOW && dto.templateId !== undefined) {
      throw new BadRequestException(
        'Campanhas de fluxo nao aceitam templateId direto. O template deve ser configurado nas etapas do fluxo',
      );
    }

    if (dto.type === CampaignType.EMAIL && !dto.templateId) {
      throw new BadRequestException('Campanhas EMAIL exigem templateId');
    }

    if (dto.type !== CampaignType.SMS && dto.type !== CampaignType.PUSH && messageText !== undefined) {
      throw new BadRequestException('messageText e permitido apenas para campanhas SMS e PUSH');
    }

    if ((dto.type === CampaignType.SMS || dto.type === CampaignType.PUSH) && !dto.templateId && !messageText) {
      throw new BadRequestException('Campanhas SMS/PUSH exigem templateId ou messageText');
    }
  }

  private validateUpdateRules(
    campaignType: CampaignType,
    updatableFields: Omit<UpdateCampaignDto, 'status'>,
    effectiveTemplateId?: string,
    effectiveMessageText?: string,
  ): void {
    if (campaignType !== CampaignType.FLOW && updatableFields.recurrenceRule !== undefined) {
      throw new BadRequestException('recurrenceRule e permitido apenas para campanhas FLOW');
    }

    if (campaignType !== CampaignType.FLOW && updatableFields.maxOccurrences !== undefined) {
      throw new BadRequestException('maxOccurrences e permitido apenas para campanhas FLOW');
    }

    if (
      campaignType !== CampaignType.SMS
      && campaignType !== CampaignType.PUSH
      && updatableFields.messageText !== undefined
    ) {
      throw new BadRequestException('messageText e permitido apenas para campanhas SMS e PUSH');
    }

    if (campaignType === CampaignType.EMAIL && !effectiveTemplateId) {
      throw new BadRequestException('Campanhas EMAIL exigem templateId');
    }

    if ((campaignType === CampaignType.SMS || campaignType === CampaignType.PUSH) && !effectiveTemplateId && !effectiveMessageText) {
      throw new BadRequestException('Campanhas SMS/PUSH exigem templateId ou messageText');
    }
  }
}
