import { Type } from 'class-transformer';
import { IsEnum, IsString, MinLength, IsOptional, IsArray, IsInt, Min, IsUUID, IsUrl, ArrayMinSize, ValidateNested, Equals, IsObject } from 'class-validator';
import { ApiExtraModels, ApiProperty, ApiPropertyOptional, getSchemaPath } from '@nestjs/swagger';
import { CampaignFlowAudienceMode } from '@prisma/client';
import { FlowStepType } from '../interfaces/flow-steps.interface';

export enum CampaignFlowStatusDto {
  INACTIVE = 'INACTIVE',
  ACTIVE = 'ACTIVE',
  ARCHIVED = 'ARCHIVED',
}

export class BaseStepDto {
  @ApiPropertyOptional({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'ID do step. Opcional; quando omitido, o backend gera automaticamente.',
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

export class DelayStepDto extends BaseStepDto {
  @ApiProperty({ enum: [FlowStepType.DELAY], example: FlowStepType.DELAY })
  @Equals(FlowStepType.DELAY)
  type: FlowStepType.DELAY;

  @ApiProperty({ example: 30 })
  @IsInt()
  @Min(0)
  durationInMinutes: number;
}

export class SendEmailStepDto extends BaseStepDto {
  @ApiProperty({ enum: [FlowStepType.SEND_EMAIL], example: FlowStepType.SEND_EMAIL })
  @Equals(FlowStepType.SEND_EMAIL)
  type: FlowStepType.SEND_EMAIL;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  @IsUUID()
  templateId: string;
}

export class SendSmsStepDto extends BaseStepDto {
  @ApiProperty({ enum: [FlowStepType.SEND_SMS], example: FlowStepType.SEND_SMS })
  @Equals(FlowStepType.SEND_SMS)
  type: FlowStepType.SEND_SMS;

  @ApiProperty({ example: 'Ola {{firstName}}, sua assinatura foi ativada.' })
  @IsString()
  @MinLength(1)
  message: string;
}

export class SendPushStepDto extends BaseStepDto {
  @ApiProperty({ enum: [FlowStepType.SEND_PUSH], example: FlowStepType.SEND_PUSH })
  @Equals(FlowStepType.SEND_PUSH)
  type: FlowStepType.SEND_PUSH;

  @ApiProperty({ example: 'Temos novidades para voce!' })
  @IsString()
  @MinLength(1)
  message: string;

  @ApiProperty({
    example: 'Novidade',
    description: 'Titulo enviado no query param title da API de push. A URL de envio e configurada via PUSH_API_URL no ambiente.',
  })
  @IsString()
  @MinLength(1)
  title: string;
}

export class WebhookStepDto extends BaseStepDto {
  @ApiProperty({ enum: [FlowStepType.WEBHOOK], example: FlowStepType.WEBHOOK })
  @Equals(FlowStepType.WEBHOOK)
  type: FlowStepType.WEBHOOK;

  @ApiProperty({ example: 'https://webhook.site/abc-123' })
  @IsUrl()
  integrationUrl: string;
}

export type FlowStepDto = DelayStepDto | SendEmailStepDto | SendSmsStepDto | SendPushStepDto | WebhookStepDto;

@ApiExtraModels(DelayStepDto, SendEmailStepDto, SendSmsStepDto, SendPushStepDto, WebhookStepDto)
export class CreateFlowDto {
  @ApiPropertyOptional({
    example: '550e8400-e29b-41d4-a716-446655440020',
    description: 'ID da campanha FLOW para vincular o fluxo na criacao. Se omitido, o fluxo e criado sem campanha.',
  })
  @IsOptional()
  @IsUUID()
  campaignId?: string;

  @ApiPropertyOptional({
    example: '550e8400-e29b-41d4-a716-446655440030',
    description: 'ID da audiencia vinculada ao fluxo. Define os criterios de segmentacao dos players.',
  })
  @IsOptional()
  @IsUUID()
  audienceId?: string;

  @ApiProperty({ example: 'Fluxo de onboarding' })
  @IsString()
  @MinLength(1)
  name: string;

  @ApiPropertyOptional({ enum: CampaignFlowStatusDto, example: CampaignFlowStatusDto.INACTIVE })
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

  @ApiPropertyOptional({ type: 'object', additionalProperties: true, example: { channel: 'EMAIL' } })
  @IsOptional()
  @IsObject()
  rules?: Record<string, unknown>;

  @ApiProperty({
    description: 'Lista de passos do fluxo com discriminador pelo campo type.',
    type: 'array',
    items: {
      oneOf: [
        { $ref: getSchemaPath(DelayStepDto) },
        { $ref: getSchemaPath(SendEmailStepDto) },
        { $ref: getSchemaPath(SendSmsStepDto) },
        { $ref: getSchemaPath(SendPushStepDto) },
        { $ref: getSchemaPath(WebhookStepDto) },
      ],
      discriminator: {
        propertyName: 'type',
      },
    },
    example: [
      {
        name: 'Primeiro email',
        type: 'SEND_EMAIL',
        templateId: '550e8400-e29b-41d4-a716-446655440011',
      },
      {
        name: 'SMS de follow-up',
        type: 'SEND_SMS',
        message: 'Oi {{firstName}}, este e o seu lembrete.',
      },
      {
        name: 'Push de follow-up',
        type: 'SEND_PUSH',
        message: 'Voce tem uma nova notificacao.',
        title: 'Lembrete',
      },
    ],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => BaseStepDto, {
    discriminator: {
      property: 'type',
      subTypes: [
        { value: DelayStepDto, name: FlowStepType.DELAY },
        { value: SendEmailStepDto, name: FlowStepType.SEND_EMAIL },
        { value: SendSmsStepDto, name: FlowStepType.SEND_SMS },
        { value: SendPushStepDto, name: FlowStepType.SEND_PUSH },
        { value: WebhookStepDto, name: FlowStepType.WEBHOOK },
      ],
    },
    keepDiscriminatorProperty: true,
  })
  steps: FlowStepDto[];
}
