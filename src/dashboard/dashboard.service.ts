import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { CampaignFlowStatus, CampaignStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma/prisma.service';
import { DashboardStatsResponseDto } from './dto/dashboard-stats-response.dto';

@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getGeneralStats(): Promise<DashboardStatsResponseDto> {
    try {
      const [totalCampaigns, activeCampaigns, activeFlows, totalFlows] = await Promise.all([
        this.prisma.campaign.count(),
        this.prisma.campaign.count({
          where: {
            status: {
              in: [CampaignStatus.SCHEDULED, CampaignStatus.RUNNING, CampaignStatus.SENDING],
            },
          },
        }),
        this.prisma.campaignFlow.count({
          where: {
            status: CampaignFlowStatus.ACTIVE,
          },
        }),
        this.prisma.campaignFlow.count(),
      ]);

      return {
        campaigns: {
          total: totalCampaigns,
          active: activeCampaigns,
        },
        flows: {
          active: activeFlows,
          total: totalFlows,
        },
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Erro ao calcular estatisticas do dashboard: ${message}`);
      throw new InternalServerErrorException('Falha ao obter estatisticas gerais do dashboard');
    }
  }
}
