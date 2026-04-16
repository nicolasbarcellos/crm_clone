import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  Equals,
  IsArray,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ApiExtraModels, ApiProperty, ApiPropertyOptional, getSchemaPath } from '@nestjs/swagger';
import { CampaignFlowAudienceMode } from '@prisma/client';
import { CampaignFlowStatusDto } from './create-flow.dto';
import { FlowStepType } from '../interfaces/flow-steps.interface';

export class BaseUpsertStepDto {
  @ApiPropertyOptional({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'ID do step existente. Omitir para criar novo step.',
  })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty({ example: 'Enviar email inicial' })
  @IsString()
  @MinLength(1)
  name: string;

  @ApiProperty({ enum: FlowStepType, example: FlowStepType.SEND_EMAIL })
  @IsEnum(FlowStepType)
  type: FlowStepType;
}

export class UpsertDelayStepDto extends BaseUpsertStepDto {
  @ApiProperty({ enum: [FlowStepType.DELAY], example: FlowStepType.DELAY })
  @Equals(FlowStepType.DELAY)
  type: FlowStepType.DELAY;

  @ApiProperty({ example: 30 })
  @IsInt()
  @Min(0)
  durationInMinutes: number;
}

export class UpsertSendEmailStepDto extends BaseUpsertStepDto {
  @ApiProperty({ enum: [FlowStepType.SEND_EMAIL], example: FlowStepType.SEND_EMAIL })
  @Equals(FlowStepType.SEND_EMAIL)
  type: FlowStepType.SEND_EMAIL;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  @IsUUID()
  templateId: string;
}

export class UpsertSendSmsStepDto extends BaseUpsertStepDto {
  @ApiProperty({ enum: [FlowStepType.SEND_SMS], example: FlowStepType.SEND_SMS })
  @Equals(FlowStepType.SEND_SMS)
  type: FlowStepType.SEND_SMS;

  @ApiProperty({ example: 'Ola {{firstName}}, seu pedido foi aprovado.' })
  @IsString()
  @MinLength(1)
  message: string;
}

export class UpsertSendPushStepDto extends BaseUpsertStepDto {
  @ApiProperty({ enum: [FlowStepType.SEND_PUSH], example: FlowStepType.SEND_PUSH })
  @Equals(FlowStepType.SEND_PUSH)
  type: FlowStepType.SEND_PUSH;

  @ApiProperty({ example: 'Voce recebeu uma nova promocao.' })
  @IsString()
  @MinLength(1)
  message: string;

  @ApiProperty({
    example: 'Promocao relampago',
    description: 'Titulo enviado no query param title da API de push. A URL de envio e configurada via PUSH_API_URL no ambiente.',
  })
  @IsString()
  @MinLength(1)
  title: string;
}

export class UpsertWebhookStepDto extends BaseUpsertStepDto {
  @ApiProperty({ enum: [FlowStepType.WEBHOOK], example: FlowStepType.WEBHOOK })
  @Equals(FlowStepType.WEBHOOK)
  type: FlowStepType.WEBHOOK;

  @ApiProperty({ example: 'https://webhook.site/abc-123' })
  @IsUrl()
  integrationUrl: string;
}

export type UpsertFlowStepDto =
  | UpsertDelayStepDto
  | UpsertSendEmailStepDto
  | UpsertSendSmsStepDto
  | UpsertSendPushStepDto
  | UpsertWebhookStepDto;

@ApiExtraModels(
  UpsertDelayStepDto,
  UpsertSendEmailStepDto,
  UpsertSendSmsStepDto,
  UpsertSendPushStepDto,
  UpsertWebhookStepDto,
)
export class UpdateFlowDto {
  @ApiPropertyOptional({ example: '550e8400-e29b-41d4-a716-446655440030' })
  @IsOptional()
  @IsUUID()
  audienceId?: string;

  @ApiPropertyOptional({ example: 'Fluxo de onboarding atualizado' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @ApiPropertyOptional({
    enum: CampaignFlowStatusDto,
    example: CampaignFlowStatusDto.INACTIVE,
  })
  @IsOptional()
  @IsEnum(CampaignFlowStatusDto)
  status?: CampaignFlowStatusDto;

  @ApiPropertyOptional({
    enum: CampaignFlowAudienceMode,
    default: CampaignFlowAudienceMode.BACKFILL,
    description:
      'BACKFILL: processa todos os players que ja atendem aos criterios ao iniciar a campanha. ' +
      'FORWARD_ONLY: ignora players atuais e processa apenas os que entrarem nos criterios depois do inicio.',
  })
  @IsOptional()
  @IsEnum(CampaignFlowAudienceMode)
  audienceMode?: CampaignFlowAudienceMode;

  @ApiPropertyOptional({
    description:
      'Lista final de passos na ordem desejada. Steps com id sao atualizados, steps sem id sao criados, steps antigos omitidos sao removidos.',
    type: 'array',
    items: {
      oneOf: [
        { $ref: getSchemaPath(UpsertDelayStepDto) },
        { $ref: getSchemaPath(UpsertSendEmailStepDto) },
        { $ref: getSchemaPath(UpsertSendSmsStepDto) },
        { $ref: getSchemaPath(UpsertSendPushStepDto) },
        { $ref: getSchemaPath(UpsertWebhookStepDto) },
      ],
      discriminator: {
        propertyName: 'type',
      },
    },
    example: [
      {
        id: '550e8400-e29b-41d4-a716-446655440010',
        name: 'Primeiro email atualizado',
        type: 'SEND_EMAIL',
        templateId: '550e8400-e29b-41d4-a716-446655440011',
      },
      {
        name: 'SMS de confirmacao',
        type: 'SEND_SMS',
        message: 'Oi {{firstName}}, pagamento confirmado.',
      },
      {
        name: 'Push de confirmacao',
        type: 'SEND_PUSH',
        message: 'Seu pagamento foi confirmado.',
        title: 'Pagamento confirmado',
      },
    ],
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => BaseUpsertStepDto, {
    discriminator: {
      property: 'type',
      subTypes: [
        { value: UpsertDelayStepDto, name: FlowStepType.DELAY },
        { value: UpsertSendEmailStepDto, name: FlowStepType.SEND_EMAIL },
        { value: UpsertSendSmsStepDto, name: FlowStepType.SEND_SMS },
        { value: UpsertSendPushStepDto, name: FlowStepType.SEND_PUSH },
        { value: UpsertWebhookStepDto, name: FlowStepType.WEBHOOK },
      ],
    },
    keepDiscriminatorProperty: true,
  })
  steps?: UpsertFlowStepDto[];

  @ApiPropertyOptional({
    description: 'Rules opcionais do fluxo',
    type: 'object',
    additionalProperties: true,
  })
  @IsOptional()
  @IsObject()
  rules?: Record<string, unknown>;
}
