import { IsEnum, IsIn, IsOptional, IsString, Max, Min } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { TemplateType, TemplateStatus } from './create-template.dto';

export const TEMPLATE_SORT_BY_FIELDS = ['createdAt', 'updatedAt', 'name'] as const;
export type TemplateSortByField = (typeof TEMPLATE_SORT_BY_FIELDS)[number];

export class QueryTemplateDto {
  @ApiPropertyOptional({ enum: TemplateType, example: TemplateType.EMAIL })
  @IsOptional()
  @IsEnum(TemplateType)
  type?: TemplateType;

  @ApiPropertyOptional({ enum: TemplateStatus, example: TemplateStatus.ACTIVE })
  @IsOptional()
  @IsEnum(TemplateStatus)
  status?: TemplateStatus;

  @ApiPropertyOptional({ example: 'boas-vindas' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.toLowerCase())
  name?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Transform(({ value }) => parseInt(value, 10))
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @Transform(({ value }) => parseInt(value, 10))
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ enum: TEMPLATE_SORT_BY_FIELDS, example: 'createdAt' })
  @IsOptional()
  @IsIn(TEMPLATE_SORT_BY_FIELDS)
  sortBy?: TemplateSortByField;

  @ApiPropertyOptional({ example: 'desc', enum: ['asc', 'desc'] })
  @IsOptional()
  @IsEnum(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}
