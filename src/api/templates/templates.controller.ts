import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiSecurity,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { TemplatesService } from './templates.service';
import { CreateTemplateDto, TemplateStatus, TemplateType } from './dto/create-template.dto';
import { UpdateTemplateDto } from './dto/update-template.dto';
import { QueryTemplateDto, TEMPLATE_SORT_BY_FIELDS } from './dto/query-template.dto';
import { RenderTemplateDto } from './dto/render-template.dto';
import { TemplateVariableDto } from './dto/template-variable.dto';

@ApiTags('Templates')
@ApiSecurity('x-api-key')
@Controller('templates')
export class TemplatesController {
  constructor(private readonly templatesService: TemplatesService) {}

  @ApiOperation({ summary: 'Cria um template' })
  @ApiCreatedResponse({ description: 'Template criado com sucesso' })
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createTemplateDto: CreateTemplateDto) {
    return this.templatesService.create(createTemplateDto);
  }

  @ApiOperation({
    summary: 'Lista templates com paginacao, ordenacao e filtros opcionais',
  })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'name', required: false })
  @ApiQuery({ name: 'type', required: false, enum: TemplateType })
  @ApiQuery({ name: 'status', required: false, enum: TemplateStatus })
  @ApiQuery({ name: 'sortBy', required: false, enum: TEMPLATE_SORT_BY_FIELDS })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({ description: 'Lista paginada/filtrada de templates' })
  @Get()
  findAll(@Query() query: QueryTemplateDto) {
    return this.templatesService.findAll(query);
  }

  @ApiOperation({ summary: 'Lista variaveis disponiveis para uso no template (Handlebars)' })
  @ApiOkResponse({
    description: 'Lista de variaveis disponiveis para insercao no editor',
    type: TemplateVariableDto,
    isArray: true,
  })
  @Get('variables')
  getAvailableVariables(): TemplateVariableDto[] {
    return this.templatesService.getAvailableVariables();
  }

  @ApiOperation({ summary: 'Busca template por ID' })
  @ApiParam({ name: 'id', description: 'ID do template' })
  @ApiOkResponse({ description: 'Template encontrado' })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.templatesService.findOne(id);
  }

  @ApiOperation({ summary: 'Atualiza template por ID' })
  @ApiParam({ name: 'id', description: 'ID do template' })
  @ApiOkResponse({ description: 'Template atualizado' })
  @Patch(':id')
  update(@Param('id') id: string, @Body() updateTemplateDto: UpdateTemplateDto) {
    return this.templatesService.update(id, updateTemplateDto);
  }

  @ApiOperation({ summary: 'Arquiva template' })
  @ApiParam({ name: 'id', description: 'ID do template' })
  @ApiOkResponse({ description: 'Template arquivado' })
  @Post(':id/archive')
  archive(@Param('id') id: string) {
    return this.templatesService.archive(id);
  }

  @ApiOperation({ summary: 'Remove template por ID' })
  @ApiParam({ name: 'id', description: 'ID do template' })
  @ApiNoContentResponse({ description: 'Template removido' })
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.templatesService.remove(id);
  }

  @ApiOperation({ summary: 'Renderiza um template com dados' })
  @ApiParam({ name: 'id', description: 'ID do template' })
  @ApiOkResponse({ description: 'Template renderizado' })
  @Post(':id/render')
  render(@Param('id') id: string, @Body() renderTemplateDto: RenderTemplateDto) {
    return this.templatesService.render(id, renderTemplateDto);
  }

  @ApiOperation({ summary: 'Consulta se contato esta na lista de supressao' })
  @ApiQuery({ name: 'email', required: false })
  @ApiQuery({ name: 'phone', required: false })
  @ApiQuery({ name: 'deviceId', required: false })
  @ApiOkResponse({ description: 'Resultado da consulta de supressao' })
  @Get('check-suppression')
  checkSuppression(
    @Query('email') email?: string,
    @Query('phone') phone?: string,
    @Query('deviceId') deviceId?: string,
  ) {
    return this.templatesService.checkSuppression(email, phone, deviceId);
  }
}
