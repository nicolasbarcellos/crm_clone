import { Controller, Get } from '@nestjs/common';
import { ApiSecurity, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DashboardStatsResponseDto } from './dto/dashboard-stats-response.dto';
import { DashboardService } from './dashboard.service';

@ApiTags('Dashboard')
@ApiSecurity('x-api-key')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @ApiOperation({ summary: 'Retorna estatisticas gerais do dashboard' })
  @ApiOkResponse({ type: DashboardStatsResponseDto })
  @Get('stats')
  async getStats(): Promise<DashboardStatsResponseDto> {
    return await this.dashboardService.getGeneralStats();
  }
}
