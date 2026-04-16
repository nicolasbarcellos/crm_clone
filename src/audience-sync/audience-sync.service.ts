import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { CampaignStatus, CampaignType, FlowExecutionStatus, Prisma } from '@prisma/client';
import * as cronParser from 'cron-parser';
import { isPrismaUniqueConstraintError } from '../common/utils/prisma-error.utils';
import { PrismaService } from '../database/prisma/prisma.service';
import { PlayersDatabaseService } from '../integrations/players/players-database.service';
import { FlowExecutionQueue } from '../flows/queues/flow-execution-queue';
import { toPrismaJson } from '../common/utils/prisma-json.utils';
import { AudiencesService } from '../audiences/audiences.service';

@Injectable()
export class AudienceSyncService implements OnApplicationBootstrap{
  private readonly logger = new Logger(AudienceSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly playersDatabaseService: PlayersDatabaseService,
    private readonly flowExecutionQueue: FlowExecutionQueue,
    private readonly audiencesService: AudiencesService,
  ) {}

  async onApplicationBootstrap() {
    this.logger.log('🚀 Servidor online! Forçando a primeira varredura do Radar imediatamente...');
    // Chama o radar manualmente na hora que o NestJS liga
    await this.syncAudiences(); 
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async syncAudiences() {
    const runningFlowCampaigns = await this.prisma.campaign.findMany({
      where: {
        status: CampaignStatus.RUNNING,
        type: CampaignType.FLOW,
      },
      include: {
        flows: {
          include: {
            audience: true,
          },
        },
      },
    });

    for (const campaign of runningFlowCampaigns) {
      if (campaign.flows.length === 0) {
        this.logger.warn(`Campanha ${campaign.id} sem fluxos. Ignorando sincronizacao.`);
        continue;
      }

      for (const flow of campaign.flows) {
        if (!flow.audience) {
          this.logger.warn(`Flow ${flow.id} sem audiencia vinculada. Ignorando.`);
          continue;
        }

        const latestSnapshot = await this.prisma.flowSnapshot.findFirst({
          where: { flowId: flow.id },
          orderBy: { createdAt: 'desc' },
        });

        if (!latestSnapshot) {
          this.logger.warn(`Flow ${flow.id} sem snapshot. Ignorando sincronizacao.`);
          continue;
        }

        let matchedPlayerIdsRaw: Array<string | number>;
        try {
          matchedPlayerIdsRaw = await this.playersDatabaseService.getPlayersFromAudienceRules(flow.audience.rules);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          this.logger.error(
            `Falha ao traduzir/executar regras da audiencia ${flow.audience.id} na campanha ${campaign.id}: ${message}`,
          );
          continue;
        }

        const matchedPlayerIds = this.normalizePlayerIds(matchedPlayerIdsRaw);
        this.logger.log(`Audiencia ${flow.audience.id} retornou ${matchedPlayerIds.length} jogadores.`);

        if (matchedPlayerIds.length === 0) {
          this.logger.log(`Fluxo ${flow.id} sem jogadores validos para processar.`);
          continue;
        }

        const existingExecutions = await this.prisma.flowExecution.findMany({
          where: {
            campaignId: campaign.id,
            flowId: flow.id,
            playerId: { in: matchedPlayerIds },
          },
          select: { playerId: true },
        });

        const alreadyProcessedIds = new Set(
          existingExecutions
            .map((execution) => execution.playerId)
            .filter((playerId): playerId is number => playerId !== null),
        );

        const newPlayerIds = matchedPlayerIds.filter((playerId) => !alreadyProcessedIds.has(playerId));

        if (newPlayerIds.length === 0) {
          this.logger.log(`Fluxo ${flow.id} sem novos jogadores para processar.`);
          continue;
        }

        const contactsByPlayerId = await this.playersDatabaseService.getPlayersContactInfo(
          newPlayerIds.map((playerId) => String(playerId)),
        );

        for (const playerId of newPlayerIds) {
          const contactInfo = contactsByPlayerId[String(playerId)];
          const recipient = contactInfo?.emailP?.trim() || contactInfo?.phoneP?.trim();

          if (!recipient) {
            this.logger.warn(`Jogador ${playerId} sem email/telefone no legado. Ignorando.`);
            continue;
          }

          const contextData = toPrismaJson<Prisma.InputJsonObject>({
            playerId,
            playerIdP: playerId,
            emailP: contactInfo?.emailP ?? null,
            phoneP: contactInfo?.phoneP ?? null,
          });

          try {
            const execution = await this.prisma.flowExecution.create({
              data: {
                snapshotId: latestSnapshot.id,
                campaignId: campaign.id,
                flowId: flow.id,
                playerId,
                recipient,
                currentStepIndex: 0,
                status: FlowExecutionStatus.RUNNING,
                contextData,
              },
            });

            await this.flowExecutionQueue.addFlowExecutionJob({
              executionId: execution.id,
            });

            this.logger.log(
              `Jogador ${playerId} injetado no fluxo ${flow.id} da campanha ${campaign.id}`,
            );
          } catch (error) {
            if (isPrismaUniqueConstraintError(error)) {
              this.logger.warn(
                `Jogador ${playerId} ja possui execucao no fluxo ${flow.id}. Ignorando duplicidade.`,
              );
              continue;
            }

            throw error;
          }
        }

        if (flow.audienceId && newPlayerIds.length > 0) {
          void this.audiencesService.populateLeadsCache(flow.audienceId);
        }
      }

      const recurrenceRule = campaign.recurrenceRule;

      if (!recurrenceRule) {
        await this.prisma.campaign.update({
          where: { id: campaign.id },
          data: { status: CampaignStatus.COMPLETED },
        });
        continue;
      }

      const newOccurrences = campaign.currentOccurrences + 1;
      const hasReachedLimit = campaign.maxOccurrences !== null && newOccurrences >= campaign.maxOccurrences;

      if (hasReachedLimit) {
        await this.prisma.campaign.update({
          where: { id: campaign.id },
          data: {
            currentOccurrences: newOccurrences,
            status: CampaignStatus.COMPLETED,
          },
        });
        continue;
      }

      try {
        const interval = cronParser.CronExpressionParser.parse(recurrenceRule);
        const nextDate = interval.next().toDate();

        await this.prisma.campaign.update({
          where: { id: campaign.id },
          data: {
            currentOccurrences: newOccurrences,
            scheduledAt: nextDate,
            status: CampaignStatus.SCHEDULED,
          },
        });
      } catch {
        this.logger.error(`Regra CRON invalida na campanha ${campaign.id}`);
        await this.prisma.campaign.update({
          where: { id: campaign.id },
          data: { status: CampaignStatus.FAILED },
        });
      }
    }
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
}
