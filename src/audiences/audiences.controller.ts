import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiSecurity,
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Audience } from '@prisma/client';
import { AudiencesService } from './audiences.service';
import { AudienceMetadataResponseDto } from './dto/audience-metadata-response.dto';
import { CreateAudienceDto } from './dto/create-audience.dto';
import { AUDIENCE_SORT_BY_FIELDS, QueryAudienceDto } from './dto/query-audience.dto';
import { UpdateAudienceDto } from './dto/update-audience.dto';

@ApiTags('Audiences')
@ApiSecurity('x-api-key')
@Controller('audiences')
export class AudiencesController {
  constructor(private readonly audiencesService: AudiencesService) {}

  @ApiOperation({
    summary: 'Cria uma nova audiencia',
    description: 'Cadastra a audiencia com regras JSON do Query Builder visual para segmentacao.',
  })
  @ApiBody({ type: CreateAudienceDto })
  @ApiCreatedResponse({ description: 'Audiencia criada com sucesso' })
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createAudienceDto: CreateAudienceDto): Promise<Audience> {
    return await this.audiencesService.create(createAudienceDto);
  }

  @ApiOperation({
    summary: 'Lista audiencias com paginacao, ordenacao e filtros opcionais',
  })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'name', required: false })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  @ApiQuery({ name: 'sortBy', required: false, enum: AUDIENCE_SORT_BY_FIELDS })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({ description: 'Lista paginada de audiencias' })
  @Get()
  async findAll(
    @Query() query: QueryAudienceDto,
  ): Promise<{ data: Audience[]; meta: { total: number; page: number; limit: number; totalPages: number } }> {
    return await this.audiencesService.findAll(query);
  }

  @ApiOperation({ summary: 'Retorna metadata do Query Builder' })
  @ApiOkResponse({
    description: 'Fields, operadores e eventos para montar regras de audiencia no front-end',
    type: AudienceMetadataResponseDto,
  })
  @Get('metadata')
  async getMetadata(): Promise<AudienceMetadataResponseDto> {
    return await this.audiencesService.getAudienceMetadata();
  }

  @ApiOperation({ summary: 'Retorna contagem de leads da audiencia (com cache Redis)' })
  @ApiParam({ name: 'id', description: 'ID da audiencia' })
  @ApiOkResponse({
    description: 'Total de leads',
    schema: { example: { total: 1540, updatedAt: '2026-03-31T12:00:00.000Z', cached: true } },
  })
  @Get(':id/leads')
  async countLeads(@Param('id') id: string) {
    return this.audiencesService.countLeads(id);
  }

  @ApiOperation({ summary: 'Busca audiencia por ID' })
  @ApiParam({ name: 'id', description: 'ID da audiencia' })
  @ApiOkResponse({ description: 'Audiencia encontrada' })
  @Get(':id')
  async findOne(@Param('id') id: string): Promise<Audience> {
    return await this.audiencesService.findOne(id);
  }

  @ApiOperation({
    summary: 'Atualiza audiencia por ID',
    description: 'Permite atualizar nome, descricao, status ativo e rules (JSON do Query Builder).',
  })
  @ApiParam({ name: 'id', description: 'ID da audiencia' })
  @ApiBody({ type: UpdateAudienceDto })
  @ApiOkResponse({ description: 'Audiencia atualizada com sucesso' })
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateAudienceDto: UpdateAudienceDto,
  ): Promise<Audience> {
    return await this.audiencesService.update(id, updateAudienceDto);
  }

  @ApiOperation({ summary: 'Remove audiencia por ID' })
  @ApiParam({ name: 'id', description: 'ID da audiencia' })
  @ApiNoContentResponse({ description: 'Audiencia removida com sucesso' })
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string): Promise<void> {
    await this.audiencesService.remove(id);
  }
}
