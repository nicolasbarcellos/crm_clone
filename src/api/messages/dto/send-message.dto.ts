import { IsEmail, IsEnum, IsString, IsObject, IsOptional, IsNotEmpty, IsUUID, ValidateIf } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum MessageChannel {
  EMAIL = 'EMAIL',
  SMS = 'SMS',
  PUSH = 'PUSH',
}

export class SendMessageDto {
  @ApiProperty({ enum: MessageChannel, example: MessageChannel.EMAIL })
  @IsEnum(MessageChannel, { message: 'O campo channel deve ser EMAIL, SMS ou PUSH' })
  @IsNotEmpty()
  channel: MessageChannel;

  @ApiProperty({ example: 'cliente@example.com' })
  @IsString()
  @IsNotEmpty()
  recipient: string;

  @ApiPropertyOptional({ example: '550e8400-e29b-41d4-a716-446655440000' })
  @ValidateIf((o: SendMessageDto) => o.channel === MessageChannel.EMAIL || !!o.templateId)
  @IsUUID('all', { message: 'templateId deve ser um UUID valido' })
  @ValidateIf((o: SendMessageDto) => o.channel === MessageChannel.EMAIL)
  @IsNotEmpty({ message: 'templateId e obrigatorio para EMAIL' })
  templateId?: string;

  @ApiPropertyOptional({ example: 'Mensagem enviada sem template' })
  @ValidateIf((o: SendMessageDto) => !o.templateId)
  @IsString()
  @IsNotEmpty({ message: 'message e obrigatoria quando templateId nao for informado' })
  message?: string;

  @ApiPropertyOptional({
    description: 'Obrigatorio para PUSH. Enviado como query param `title` na API de push.',
    example: 'Notificacao',
  })
  @ValidateIf((o: SendMessageDto) => o.channel === MessageChannel.PUSH)
  @IsNotEmpty({ message: 'title e obrigatorio para PUSH' })
  @IsString()
  title?: string;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    example: { firstName: 'Pedro' },
  })
  @IsObject({ message: 'variables deve ser um objeto JSON' })
  @IsOptional()
  variables?: Record<string, any>;

  @ApiPropertyOptional({ example: '550e8400-e29b-41d4-a716-446655440001' })
  @IsString()
  @IsOptional()
  campaignId?: string;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    example: { source: 'crm-panel' },
  })
  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;
}
