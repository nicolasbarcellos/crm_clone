import { Injectable, Logger, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Audience, Prisma } from '@prisma/client';
import { toPrismaJson } from '../common/utils/prisma-json.utils';
import { PrismaService } from '../database/prisma/prisma.service';
import { PlayersDatabaseService } from '../integrations/players/players-database.service';
import { RateLimitConfigService } from '../rate-limit-config/rate-limit-config.service';
import { AudienceMetadataResponseDto } from './dto/audience-metadata-response.dto';
import { CreateAudienceDto } from './dto/create-audience.dto';
import { AUDIENCE_SORT_BY_FIELDS, QueryAudienceDto } from './dto/query-audience.dto';
import { UpdateAudienceDto } from './dto/update-audience.dto';

const AUDIENCE_METADATA_CACHE_KEY = 'audience:metadata';
const AUDIENCE_METADATA_CACHE_TTL_SECONDS = 3600;
const AUDIENCE_LEADS_CACHE_KEY = (id: string) => `audience:leads:${id}`;
const AUDIENCE_LEADS_CACHE_TTL_SECONDS = 3600;

const STATIC_FIELDS = [
  { category: 'Dados Pessoais', label: 'Email', value: 'emailP', type: 'string' },
  { category: 'Dados Pessoais', label: 'CPF', value: 'cpfP', type: 'string' },
  { category: 'Dados Pessoais', label: 'Telefone', value: 'phoneP', type: 'string' },
  { category: 'Dados Pessoais', label: 'Nome', value: 'nameP', type: 'string' },
  { category: 'Dados Pessoais', label: 'ID do Jogador', value: 'idP', type: 'string' },
  { category: 'Atividade', label: 'Status do Jogador', value: 'statusP', type: 'date' },
  { category: 'Atividade', label: 'Permite E-mail', value: 'sendmailP', type: 'boolean' },
  { category: 'Atividade', label: 'Data de Cadastro', value: 'createdatP', type: 'date' },
  { category: 'Financeiro', label: 'Ultimo Deposito', value: 'lastDepositP', type: 'date' },
  { category: 'Origem', label: 'UTM Source', value: 'utm_source', type: 'string' },
] as const;

type StaticOperator = {
  label: string;
  value: string;
  meta?: {
    units: string[];
  };
};

// Transformando num objeto para agrupar os operadores por "tipo" de dado
const STATIC_OPERATORS: Record<string, StaticOperator[]> = {
  event: [
    { label: 'Converteu', value: 'converted' },
    { label: 'Não converteu', value: 'not_converted' },
  ],
  string: [
    { label: 'Contem', value: 'contains' },
    { label: 'Igual', value: 'equals' },
    { label: 'Diferente', value: 'not_equals' },
    { label: 'Comeca com', value: 'starts_with' },
    { label: 'Termina com', value: 'ends_with' },
  ],
  number: [
    { label: 'Igual', value: 'equals' },
    { label: 'Maior que', value: 'greater_than' },
    { label: 'Maior ou igual', value: 'greater_or_equal' },
    { label: 'Menor que', value: 'less_than' },
    { label: 'Menor ou igual', value: 'less_or_equal' },
  ],
  date: [
    { label: 'Antes de', value: 'before' },
    { label: 'Depois de', value: 'after' },
    { label: 'Exatamente em', value: 'equals' },
    {
      label: 'Nos últimos',
      value: 'nos_ultimos',
      meta: { units: ['dias', 'semanas', 'meses'] },
    },
  ],
  boolean: [
    { label: 'É verdadeiro', value: 'true' },
    { label: 'É falso', value: 'false' },
  ],
};

@Injectable()
export class AudiencesService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AudiencesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly rateLimitConfigService: RateLimitConfigService,
    private readonly playersDatabaseService: PlayersDatabaseService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.syncMetadataCache();
    } catch (error) {
      this.logger.error(`Falha ao gerar cache inicial de metadata: ${error.message}`);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async syncMetadataCache(): Promise<AudienceMetadataResponseDto> {
    const eventNames = await this.playersDatabaseService.fetchDistinctBranchEventNames();

    const events = [...new Set(eventNames)]
      .map((eventName) => ({
        label: this.formatEventLabel(eventName),
        value: eventName,
      }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));

    const metadata: AudienceMetadataResponseDto = {
      fields: [...STATIC_FIELDS],
      operators: STATIC_OPERATORS,
      events,
    };

    const redis = await this.rateLimitConfigService.getRedisClient();
    await redis.setex(
      AUDIENCE_METADATA_CACHE_KEY,
      AUDIENCE_METADATA_CACHE_TTL_SECONDS,
      JSON.stringify(metadata),
    );

    return metadata;
  }

  async getAudienceMetadata(): Promise<AudienceMetadataResponseDto> {
    const redis = await this.rateLimitConfigService.getRedisClient();
    const cachedMetadata = await redis.get(AUDIENCE_METADATA_CACHE_KEY);

    if (cachedMetadata) {
      try {
        return JSON.parse(cachedMetadata) as AudienceMetadataResponseDto;
      } catch {
        this.logger.warn('Cache de audience metadata invalido. Regenerando...');
      }
    }

    return await this.syncMetadataCache();
  }

  private formatEventLabel(eventName: string): string {
    return eventName
      .trim()
      .replace(/_/g, ' ')
      .split(/\s+/)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');
  }

  async create(createAudienceDto: CreateAudienceDto): Promise<Audience> {
    const audience = await this.prisma.audience.create({
      data: {
        name: createAudienceDto.name,
        ...(createAudienceDto.description !== undefined ? { description: createAudienceDto.description } : {}),
        ...(createAudienceDto.isActive !== undefined ? { isActive: createAudienceDto.isActive } : {}),
        rules: toPrismaJson<Prisma.InputJsonObject>(createAudienceDto.rules),
      },
    });

    void this.populateLeadsCache(audience.id);

    return audience;
  }

  async findAll(query: QueryAudienceDto): Promise<{ data: Audience[]; meta: { total: number; page: number; limit: number; totalPages: number } }> {
    const {
      page = 1,
      limit = 20,
      name,
      isActive,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = query;

    const safeSortBy = AUDIENCE_SORT_BY_FIELDS.includes(sortBy) ? sortBy : 'createdAt';

    const where: Prisma.AudienceWhereInput = {
      ...(name ? { name: { contains: name } } : {}),
      ...(isActive !== undefined ? { isActive } : {}),
    };

    const skip = (page - 1) * limit;

    const [audiences, total] = await Promise.all([
      this.prisma.audience.findMany({
        where,
        skip,
        take: limit,
        orderBy: {
          [safeSortBy]: sortOrder,
        },
      }),
      this.prisma.audience.count({ where }),
    ]);

    return {
      data: audiences,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string): Promise<Audience> {
    const audience = await this.prisma.audience.findUnique({
      where: { id },
    });

    if (!audience) {
      throw new NotFoundException(`Audiencia com ID ${id} nao encontrada`);
    }

    return audience;
  }

  async countLeads(id: string): Promise<{ total: number; updatedAt: string; cached: boolean }> {
    const audience = await this.findOne(id);
    const redis = await this.rateLimitConfigService.getRedisClient();
    const cacheKey = AUDIENCE_LEADS_CACHE_KEY(id);
    const cached = await redis.get(cacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (typeof parsed?.total === 'number' && typeof parsed?.updatedAt === 'string') {
          return { total: parsed.total, updatedAt: parsed.updatedAt, cached: true };
        }
        this.logger.warn(`Cache com shape invalido para ${cacheKey}. Recalculando...`);
      } catch {
        this.logger.warn(`Cache invalido para ${cacheKey}. Recalculando...`);
      }
    }
    const total = await this.playersDatabaseService.countPlayersByAudienceRules(audience.rules);
    const updatedAt = new Date().toISOString();
    await redis.setex(cacheKey, AUDIENCE_LEADS_CACHE_TTL_SECONDS, JSON.stringify({ total, updatedAt }));
    return { total, updatedAt, cached: false };
  }

  async populateLeadsCache(audienceId: string): Promise<void> {
    try {
      const audience = await this.findOne(audienceId);
      const total = await this.playersDatabaseService.countPlayersByAudienceRules(audience.rules);
      const updatedAt = new Date().toISOString();
      const redis = await this.rateLimitConfigService.getRedisClient();
      await redis.setex(
        AUDIENCE_LEADS_CACHE_KEY(audienceId),
        AUDIENCE_LEADS_CACHE_TTL_SECONDS,
        JSON.stringify({ total, updatedAt }),
      );
    } catch (err) {
      this.logger.error(`Erro ao popular cache de leads para audiencia ${audienceId}: ${err.message}`);
    }
  }

  async removeLeadsCache(audienceId: string): Promise<void> {
    try {
      const redis = await this.rateLimitConfigService.getRedisClient();
      await redis.del(AUDIENCE_LEADS_CACHE_KEY(audienceId));
    } catch (err) {
      this.logger.error(`Erro ao remover cache de leads para audiencia ${audienceId}: ${err.message}`);
    }
  }

  async update(id: string, updateAudienceDto: UpdateAudienceDto): Promise<Audience> {
    await this.findOne(id);

    const audience = await this.prisma.audience.update({
      where: { id },
      data: {
        ...(updateAudienceDto.name !== undefined ? { name: updateAudienceDto.name } : {}),
        ...(updateAudienceDto.description !== undefined ? { description: updateAudienceDto.description } : {}),
        ...(updateAudienceDto.isActive !== undefined ? { isActive: updateAudienceDto.isActive } : {}),
        ...(updateAudienceDto.rules !== undefined
          ? { rules: toPrismaJson<Prisma.InputJsonObject>(updateAudienceDto.rules) }
          : {}),
      },
    });

    if (updateAudienceDto.rules !== undefined) {
      void this.populateLeadsCache(id);
    }

    return audience;
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);

    await this.prisma.audience.delete({
      where: { id },
    });
  }
}
