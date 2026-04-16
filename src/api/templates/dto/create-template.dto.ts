import { IsEnum, IsString, MinLength, IsOptional, IsArray, ValidateIf, IsObject } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum TemplateType {
  EMAIL = 'EMAIL',
  SMS = 'SMS',
}

export enum TemplateStatus {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  ARCHIVED = 'ARCHIVED',
}

export class CreateTemplateDto {
  @ApiProperty({ example: 'Boas-vindas Email' })
  @IsString()
  @MinLength(3)
  name: string;

  @ApiProperty({ enum: TemplateType, example: TemplateType.EMAIL })
  @IsEnum(TemplateType)
  type: TemplateType;

  @ApiPropertyOptional({ example: 'Bem-vindo(a)!' })
  @IsOptional()
  @IsString()
  subject?: string;

  @ApiPropertyOptional({ example: '<h1>Ola {{name}}</h1>' })
  @IsOptional()
  @IsString()
  @ValidateIf((o) => o.type === TemplateType.EMAIL)
  htmlContent?: string;

  @ApiPropertyOptional({ example: 'Ola {{name}}' })
  @IsOptional()
  @IsString()
  @ValidateIf((o) => o.type === TemplateType.SMS)
  textContent?: string;

  @ApiPropertyOptional({ type: [String], example: ['name', 'coupon'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  variables?: string[];

  @ApiPropertyOptional({ type: 'object', additionalProperties: true, example: { locale: 'pt-BR' } })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}
