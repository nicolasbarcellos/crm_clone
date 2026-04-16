import { Controller, Post, Get, Body, Param, HttpCode, HttpStatus, Patch, Query } from '@nestjs/common';
import {
  ApiSecurity,
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { FlowsService } from './flows.service';
import { AttachFlowCampaignDto } from './dto/attach-flow-campaign.dto';
import { CreateFlowDto } from './dto/create-flow.dto';
import { FLOW_SORT_BY_FIELDS, QueryFlowDto } from './dto/query-flow.dto';
import { UpdateFlowDto } from './dto/update-flow.dto';

@ApiTags('Flows')
@ApiSecurity('x-api-key')
@Controller('flows')
export class FlowsController {
  constructor(private readonly flowsService: FlowsService) {}

  @ApiOperation({
    summary: 'Cria um novo fluxo de automacao',
    description:
      'SEND_EMAIL exige templateId. SEND_SMS exige message. SEND_PUSH exige message e title (a URL de envio e configurada via SMS_API_URL / PUSH_API_URL no ambiente). ' +
      'audienceId vincula a audiencia de segmentacao ao fluxo. audienceMode define se players atuais sao processados (BACKFILL) ou ignorados (FORWARD_ONLY). ' +
      'campaignId e opcional para vincular o fluxo a uma campanha FLOW. O id de cada step e opcional; quando omitido, o backend gera automaticamente.',
  })
  @ApiBody({
    type: CreateFlowDto,
    description: 'Payload de criacao do fluxo. campaignId e audienceId sao opcionais.',
    examples: {
      linkedToCampaign: {
        summary: 'Fluxo completo vinculado a campanha',
        value: {
          campaignId: '550e8400-e29b-41d4-a716-446655440020',
          audienceId: '550e8400-e29b-41d4-a716-446655440030',
          audienceMode: 'BACKFILL',
          name: 'Fluxo de onboarding',
          status: 'INACTIVE',
          steps: [
            {
              id: '550e8400-e29b-41d4-a716-446655440010',
              name: 'Primeiro email',
              type: 'SEND_EMAIL',
              templateId: '550e8400-e29b-41d4-a716-446655440011',
            },
            {
              name: 'SMS de boas-vindas',
              type: 'SEND_SMS',
              message: 'Ola {{firstName}}, bem-vindo!',
            },
            {
              name: 'Push de boas-vindas',
              type: 'SEND_PUSH',
              message: 'Temos novidades para voce!',
              title: 'Bem-vindo',
            },
          ],
        },
      },
      standaloneFlow: {
        summary: 'Fluxo standalone sem campanha',
        value: {
          name: 'Fluxo standalone',
          steps: [
            {
              id: '550e8400-e29b-41d4-a716-446655440012',
              name: 'Webhook inicial',
              type: 'WEBHOOK',
              integrationUrl: 'https://webhook.site/abc-123',
            },
          ],
        },
      },
    },
  })
  @ApiCreatedResponse({ description: 'Fluxo criado com sucesso' })
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createFlowDto: CreateFlowDto) {
    return await this.flowsService.createFlow(createFlowDto);
  }

  @ApiOperation({
    summary: 'Atualiza um fluxo existente',
    description:
      'Steps com id sao atualizados, steps sem id sao criados e steps omitidos sao removidos. audienceId e audienceMode podem ser atualizados independentemente.',
  })
  @ApiParam({ name: 'id', description: 'ID do fluxo' })
  @ApiBody({
    type: UpdateFlowDto,
    description:
      'Envie os steps na ordem final desejada. O campo id e opcional para novos steps e obrigatorio para atualizar steps existentes.',
  })
  @ApiOkResponse({ description: 'Fluxo atualizado com sucesso' })
  @Patch(':id')
  async update(@Param('id') id: string, @Body() updateFlowDto: UpdateFlowDto) {
    return await this.flowsService.updateFlow(id, updateFlowDto);
  }

  @ApiOperation({ summary: 'Vincula um fluxo existente a uma campanha do tipo FLOW' })
  @ApiParam({ name: 'id', description: 'ID do fluxo' })
  @ApiBody({ type: AttachFlowCampaignDto })
  @ApiOkResponse({ description: 'Fluxo vinculado a campanha com sucesso' })
  @Patch(':id/campaign')
  async attachCampaign(@Param('id') id: string, @Body() dto: AttachFlowCampaignDto) {
    return await this.flowsService.attachFlowToCampaign(id, dto.campaignId);
  }

  @ApiOperation({
    summary: 'Lista fluxos com paginacao, ordenacao e filtros opcionais',
    description: 'O filtro campaignId e opcional para listar fluxos vinculados ou nao a campanhas.',
  })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'name', required: false })
  @ApiQuery({ name: 'campaignId', required: false })
  @ApiQuery({ name: 'sortBy', required: false, enum: FLOW_SORT_BY_FIELDS })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({ description: 'Lista paginada de fluxos' })
  @Get()
  async findAll(@Query() query: QueryFlowDto) {
    return await this.flowsService.findAll(query);
  }

  @ApiOperation({ summary: 'Retorna os detalhes de um fluxo pelo ID' })
  @ApiParam({ name: 'id', description: 'ID do fluxo' })
  @ApiOkResponse({ description: 'Detalhes do fluxo' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return await this.flowsService.findOne(id);
  }

  // Endpoint de start manual desabilitado temporariamente.
  // A criacao de execucoes de fluxo segue pelo processo automatico do sistema.
}
