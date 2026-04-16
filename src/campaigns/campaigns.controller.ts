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
import { CampaignsService } from './campaigns.service';
import { CreateCampaignDto } from './dto/create-campaign.dto';
import { CAMPAIGN_SORT_BY_FIELDS, QueryCampaignDto } from './dto/query-campaign.dto';
import { UpdateCampaignDto } from './dto/update-campaign.dto';

@ApiTags('Campaigns')
@ApiSecurity('x-api-key')
@Controller('campaigns')
export class CampaignsController {
  constructor(private readonly campaignsService: CampaignsService) {}

  @ApiOperation({
    summary: 'Lista campanhas com paginacao, ordenacao e filtros opcionais',
    description:
      'Retorna resumo dos fluxos por campanha (name, status, stepsCount). Detalhes completos dos steps devem ser consultados no endpoint de detalhe.',
  })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'name', required: false })
  @ApiQuery({ name: 'sortBy', required: false, enum: CAMPAIGN_SORT_BY_FIELDS })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({
    description: 'Lista paginada de campanhas com resumo de fluxos (name, status, stepsCount)',
  })
  @Get()
  async findAll(@Query() query: QueryCampaignDto) {
    return await this.campaignsService.findAll(query);
  }

  @ApiOperation({ summary: 'Busca campanha por ID incluindo flows' })
  @ApiParam({ name: 'id', description: 'ID da campanha' })
  @ApiOkResponse({ description: 'Campanha encontrada' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return await this.campaignsService.findOne(id);
  }

  @ApiOperation({
    summary: 'Cria uma nova campanha',
    description:
      'Campanhas FLOW suportam recorrencia via recurrenceRule (CRON) e maxOccurrences. A audiencia e configurada diretamente no fluxo (flow). Para tipos EMAIL/SMS/PUSH, recorrencia nao e permitida. Em SMS/PUSH, use templateId ou messageText.',
  })
  @ApiBody({ type: CreateCampaignDto })
  @ApiCreatedResponse({ description: 'Campanha criada com sucesso' })
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createCampaignDto: CreateCampaignDto) {
    return await this.campaignsService.create(createCampaignDto);
  }

  @ApiOperation({
    summary: 'Atualiza dados editaveis da campanha',
    description:
      'type e imutavel apos criacao. Campanhas FLOW nao aceitam templateId direto — o template deve ser configurado nas etapas do fluxo. recurrenceRule e maxOccurrences sao permitidos apenas para campanhas FLOW. Em SMS/PUSH, use templateId ou messageText. O campo status aceita somente active ou inactive para ativar/desativar.',
  })
  @ApiParam({ name: 'id', description: 'ID da campanha' })
  @ApiBody({
    type: UpdateCampaignDto,
    description:
      'Campos permitidos no PATCH. type nao pode ser enviado. Para campanhas FLOW, templateId e invalido e deve ser definido nas etapas do fluxo. recurrenceRule e maxOccurrences sao permitidos apenas em FLOW. Em SMS/PUSH, use templateId ou messageText.',
  })
  @ApiOkResponse({ description: 'Campanha atualizada com sucesso' })
  @Patch(':id')
  async update(@Param('id') id: string, @Body() updateCampaignDto: UpdateCampaignDto) {
    return await this.campaignsService.update(id, updateCampaignDto);
  }

  @ApiOperation({
    summary: 'Inicia a campanha criando snapshots de fluxo e mudando status para RUNNING',
  })
  @ApiParam({ name: 'id', description: 'ID da campanha' })
  @ApiOkResponse({ description: 'Retorna mensagem de sucesso e campanha atualizada' })
  @Patch(':id/start')
  async start(@Param('id') id: string) {
    return await this.campaignsService.startCampaign(id);
  }

  @ApiOperation({ summary: 'Pausa a campanha alterando status para PAUSED' })
  @ApiParam({ name: 'id', description: 'ID da campanha' })
  @ApiOkResponse({ description: 'Campanha pausada com sucesso' })
  @Patch(':id/pause')
  async pause(@Param('id') id: string) {
    return await this.campaignsService.pauseCampaign(id);
  }

  @ApiOperation({ summary: 'Remove campanha (bloqueado se estiver RUNNING)' })
  @ApiParam({ name: 'id', description: 'ID da campanha' })
  @ApiNoContentResponse({ description: 'Campanha removida com sucesso' })
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string) {
    await this.campaignsService.remove(id);
  }
}
