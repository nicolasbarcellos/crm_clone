import {
  Injectable,
  NotFoundException,
  ConflictException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as handlebars from 'handlebars';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CreateTemplateDto, TemplateType, TemplateStatus } from './dto/create-template.dto';
import { UpdateTemplateDto } from './dto/update-template.dto';
import { QueryTemplateDto, TEMPLATE_SORT_BY_FIELDS } from './dto/query-template.dto';
import { RenderTemplateDto } from './dto/render-template.dto';
import { TemplateVariableDto } from './dto/template-variable.dto';
import { isPrismaUniqueConstraintError } from '../../common/utils/prisma-error.utils';

@Injectable()
export class TemplatesService {
  private readonly logger = new Logger(TemplatesService.name);

  constructor(private readonly prisma: PrismaService) {
    this.registerHandlebarsHelpers();
  }

  private registerHandlebarsHelpers() {
    handlebars.registerHelper('default', (value, defaultValue) => {
      return value ?? defaultValue;
    });

    handlebars.registerHelper('formatDate', (date, format) => {
      if (!date) return '';
      const d = new Date(date);
      if (isNaN(d.getTime())) return '';
      
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const hours = String(d.getHours()).padStart(2, '0');
      const minutes = String(d.getMinutes()).padStart(2, '0');
      const seconds = String(d.getSeconds()).padStart(2, '0');

      switch (format) {
        case 'date':
          return `${year}-${month}-${day}`;
        case 'time':
          return `${hours}:${minutes}:${seconds}`;
        case 'datetime':
        default:
          return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
      }
    });

    handlebars.registerHelper('eq', (a, b) => {
      return a === b;
    });

    handlebars.registerHelper('ne', (a, b) => {
      return a !== b;
    });

    handlebars.registerHelper('gt', (a, b) => {
      return a > b;
    });

    handlebars.registerHelper('lt', (a, b) => {
      return a < b;
    });

    handlebars.registerHelper('and', (a, b) => {
      return a && b;
    });

    handlebars.registerHelper('or', (a, b) => {
      return a || b;
    });
  }

  async create(dto: CreateTemplateDto) {
    try {
      const template = await this.prisma.template.create({
        data: {
          name: dto.name,
          type: dto.type,
          status: 'ACTIVE',
          subject: dto.subject,
          htmlContent: dto.htmlContent,
          textContent: dto.type === TemplateType.SMS ? dto.textContent : null,
          variables: dto.variables || [],
          metadata: dto.metadata,
          version: 1,
        },
      });

      this.logger.log(`Template created with ID: ${template.id}`);
      return template;
    } catch (error) {
      if (isPrismaUniqueConstraintError(error)) {
        throw new ConflictException('Ja existe um template com este externalId');
      }
      throw error;
    }
  }

  async findAll(query: QueryTemplateDto) {
    const {
      type,
      status,
      name,
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = query;

    const safeSortBy = TEMPLATE_SORT_BY_FIELDS.includes(sortBy) ? sortBy : 'createdAt';

    const where: Prisma.TemplateWhereInput = {
      ...(type ? { type } : {}),
      ...(status ? { status } : {}),
      ...(name ? { name: { contains: name } } : {}),
    };

    const skip = (page - 1) * limit;

    const [templates, total] = await Promise.all([
      this.prisma.template.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [safeSortBy]: sortOrder },
      }),
      this.prisma.template.count({ where }),
    ]);

    return {
      data: templates,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  getAvailableVariables(): TemplateVariableDto[] {
    const variables: TemplateVariableDto[] = [
      {
        key: 'nameP',
        label: 'Nome do Jogador',
        category: 'Dados Pessoais',
        fallback: 'Jogador',
        example: 'Breno Stabile',
      },
      {
        key: 'emailP',
        label: 'E-mail',
        category: 'Dados Pessoais',
        example: 'breno@email.com',
      },
      {
        key: 'cpfP',
        label: 'CPF',
        category: 'Dados Pessoais',
        example: '12345678901',
      },
      {
        key: 'birthdateP',
        label: 'Data de Nascimento',
        category: 'Dados Pessoais',
        example: '1990-04-10',
      },
      {
        key: 'phoneP',
        label: 'Telefone',
        category: 'Dados Pessoais',
        example: '+5511999999999',
      },
      {
        key: 'idP',
        label: 'ID do Jogador',
        category: 'Dados Pessoais',
        example: '1029384',
      },
      {
        key: 'lastDepositP',
        label: 'Data do Ultimo Deposito',
        category: 'Financeiro',
        example: '2025-12-11',
      },
      {
        key: 'firstDepositValueP',
        label: 'Valor do 1o Deposito',
        category: 'Financeiro',
        example: '100.00',
      },
      {
        key: 'registerBonusP',
        label: 'Bonus de Registro',
        category: 'Financeiro',
        example: '50.00',
      },
      {
        key: 'lastLoginP',
        label: 'Ultimo Login',
        category: 'Atividade',
        example: '2026-03-21 08:30:00',
      },
      {
        key: 'statusP',
        label: 'Status do Jogador',
        category: 'Atividade',
        example: '1',
      },
      {
        key: 'sendmailP',
        label: 'Permite E-mail',
        category: 'Atividade',
        example: '1',
      },
      {
        key: 'createdatP',
        label: 'Data de Cadastro',
        category: 'Atividade',
        example: '2024-02-01 14:00:00',
      },
      {
        key: 'appNameP',
        label: 'Nickname',
        category: 'Dados pessoais',
        example: 'NomeA' 
      }
    ];

    return [...variables].sort((a, b) => {
      const categorySort = a.category.localeCompare(b.category, 'pt-BR');
      if (categorySort !== 0) {
        return categorySort;
      }

      return a.label.localeCompare(b.label, 'pt-BR');
    });
  }

  async findOne(id: string) {
    const template = await this.prisma.template.findUnique({
      where: { id },
    });

    if (!template) {
      throw new NotFoundException(`Template com ID ${id} nao encontrado`);
    }

    return template;
  }

  async update(id: string, dto: UpdateTemplateDto) {
    const existingTemplate = await this.findOne(id);

    const shouldIncrementVersion =
      dto.name !== undefined ||
      dto.subject !== undefined ||
      dto.htmlContent !== undefined ||
      dto.variables !== undefined ||
      (existingTemplate.type === TemplateType.SMS && dto.textContent !== undefined);

    try {
      const template = await this.prisma.template.update({
        where: { id },
        data: {
          ...(dto.name && { name: dto.name }),
          ...(dto.status && { status: dto.status }),
          ...(dto.subject !== undefined && { subject: dto.subject }),
          ...(dto.htmlContent !== undefined && { htmlContent: dto.htmlContent }),
          ...(existingTemplate.type === TemplateType.EMAIL
            ? { textContent: null }
            : dto.textContent !== undefined && { textContent: dto.textContent }),
          ...(dto.variables !== undefined && { variables: dto.variables }),
          ...(dto.metadata !== undefined && { metadata: dto.metadata }),
          ...(shouldIncrementVersion ? { version: { increment: 1 } } : {}),
        },
      });

      this.logger.log(`Template updated: ${id}`);
      return template;
    } catch (error) {
      if (isPrismaUniqueConstraintError(error)) {
        throw new ConflictException('Ja existe um template com este externalId');
      }
      throw error;
    }
  }

  async archive(id: string) {
    await this.findOne(id);

    const template = await this.prisma.template.update({
      where: { id },
      data: { status: 'ARCHIVED' },
    });

    this.logger.log(`Template archived: ${id}`);
    return template;
  }

  async remove(id: string) {
    await this.findOne(id);

    const template = await this.prisma.template.delete({
      where: { id },
    });

    this.logger.log(`Template deleted: ${id}`);
    return template;
  }

  async render(id: string, dto: RenderTemplateDto) {
    const template = await this.findOne(id);

    const content = template.type === 'EMAIL' ? template.htmlContent : template.textContent;

    if (!content) {
      throw new NotFoundException(`Nenhum conteudo encontrado para o template ${id}`);
    }

    const renderedContent = this.replaceVariables(content, dto.data);

    return {
      content: renderedContent,
      format: dto.format || (template.type === 'EMAIL' ? 'html' : 'text'),
      template: {
        id: template.id,
        name: template.name,
        type: template.type,
      },
    };
  }

  private replaceVariables(content: string, data: Record<string, any>): string {
    try {
      const template = handlebars.compile(content);
      return template(data);
    } catch (error) {
      this.logger.error(`Failed to render template with handlebars: ${error.message}`);
      throw new InternalServerErrorException('Falha ao renderizar o template');
    }
  }

  async checkSuppression(email: string, phone: string, deviceId: string): Promise<boolean> {
    const suppression = await this.prisma.suppressionList.findFirst({
      where: {
        OR: [
          { email: email || undefined },
          { phone: phone || undefined },
          { deviceId: deviceId || undefined },
        ],
      },
    });

    return !!suppression;
  }
}
