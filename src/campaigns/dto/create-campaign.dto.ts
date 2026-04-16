import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CampaignType } from '@prisma/client';
import { IsDateString, IsEnum, IsInt, IsObject, IsOptional, IsString, IsUUID, Min, MinLength } from 'class-validator';

export class CreateCampaignDto {
  @ApiProperty({ example: 'Campanha de Onboarding' })
  @IsString()
  @MinLength(1)
  name: string;

  @ApiProperty({ enum: CampaignType, example: CampaignType.FLOW })
  @IsEnum(CampaignType)
  type: CampaignType;

  @ApiPropertyOptional({
    example: '550e8400-e29b-41d4-a716-446655440001',
    description:
      'Obrigatorio para campanhas EMAIL. Opcional para SMS/PUSH one-shot. Nao permitido para FLOW.',
  })
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @ApiPropertyOptional({
    example: 'Sua oferta expira hoje. Aproveite agora.',
    description:
      'Texto livre da campanha. Permitido apenas para campanhas SMS/PUSH one-shot e usado quando nao houver templateId.',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  messageText?: string;

  @ApiPropertyOptional({ example: '2026-03-20T14:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @ApiPropertyOptional({
    example: '0 9 * * 5',
    description:
      'Expressao CRON (minuto hora dia mes dia-da-semana) para recorrencia. Permitido apenas para campanhas FLOW.',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  recurrenceRule?: string;

  @ApiPropertyOptional({
    example: 5,
    minimum: 1,
    description: 'Numero maximo de execucoes da recorrencia. Permitido apenas para campanhas FLOW.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxOccurrences?: number;

  @ApiPropertyOptional({ example: 'campaign-externa-001' })
  @IsOptional()
  @IsString()
  externalId?: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true, example: { segment: 'vip' } })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
