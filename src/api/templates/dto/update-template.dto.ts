import { IsEnum, IsString, MinLength, IsOptional, IsArray, IsObject } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { TemplateStatus } from './create-template.dto';

export class UpdateTemplateDto {
  @ApiPropertyOptional({ example: 'Template atualizado' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  name?: string;

  @ApiPropertyOptional({ enum: TemplateStatus, example: TemplateStatus.ACTIVE })
  @IsOptional()
  @IsEnum(TemplateStatus)
  status?: TemplateStatus;

  @ApiPropertyOptional({ example: 'Novo assunto' })
  @IsOptional()
  @IsString()
  subject?: string;

  @ApiPropertyOptional({ example: '<p>novo html</p>' })
  @IsOptional()
  @IsString()
  htmlContent?: string;

  @ApiPropertyOptional({ example: 'novo texto sms' })
  @IsOptional()
  @IsString()
  textContent?: string;

  @ApiPropertyOptional({ type: [String], example: ['name'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  variables?: string[];

  @ApiPropertyOptional({ type: 'object', additionalProperties: true, example: { team: 'marketing' } })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}
