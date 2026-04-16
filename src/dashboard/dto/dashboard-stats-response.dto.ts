import { ApiProperty } from '@nestjs/swagger';

export class DashboardCampaignStatsDto {
  @ApiProperty({ example: 150 })
  total: number;

  @ApiProperty({ example: 12 })
  active: number;
}

export class DashboardFlowStatsDto {
  @ApiProperty({ example: 45 })
  active: number;

  @ApiProperty({ example: 180 })
  total: number;
}

export class DashboardStatsResponseDto {
  @ApiProperty({ type: DashboardCampaignStatsDto })
  campaigns: DashboardCampaignStatsDto;

  @ApiProperty({ type: DashboardFlowStatsDto })
  flows: DashboardFlowStatsDto;
}
