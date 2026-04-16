import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
} from '@nestjs/common';
import {
  ApiSecurity,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { RateLimit } from '@prisma/client';
import { UpdateRateLimitDto } from './dto/update-rate-limit.dto';
import { RateLimitsService } from './rate-limits.service';

@ApiTags('RateLimits')
@ApiSecurity('x-api-key')
@Controller('rate-limits')
export class RateLimitsController {
  constructor(private readonly rateLimitsService: RateLimitsService) {}

  @ApiOperation({ summary: 'Lista configuracoes de rate limit' })
  @ApiOkResponse({ description: 'Lista de configuracoes de rate limit' })
  @Get()
  async findAll(): Promise<RateLimit[]> {
    return await this.rateLimitsService.findAll();
  }

  @ApiOperation({ summary: 'Busca configuracao de rate limit por ID' })
  @ApiParam({ name: 'id', description: 'ID da configuracao de rate limit' })
  @ApiOkResponse({ description: 'Configuracao de rate limit encontrada' })
  @Get(':id')
  async findOne(@Param('id') id: string): Promise<RateLimit> {
    return await this.rateLimitsService.findOne(id);
  }

  @ApiOperation({ summary: 'Atualiza configuracao de rate limit por ID' })
  @ApiParam({ name: 'id', description: 'ID da configuracao de rate limit' })
  @ApiBody({ type: UpdateRateLimitDto })
  @ApiOkResponse({ description: 'Configuracao de rate limit atualizada com sucesso' })
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateRateLimitDto: UpdateRateLimitDto,
  ): Promise<RateLimit> {
    return await this.rateLimitsService.update(id, updateRateLimitDto);
  }

}
