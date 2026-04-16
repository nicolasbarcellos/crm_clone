import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

export const FLOW_SORT_BY_FIELDS = ['createdAt', 'updatedAt', 'name'] as const;
export type FlowSortByField = (typeof FLOW_SORT_BY_FIELDS)[number];

export class QueryFlowDto {
  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Transform(({ value }) => parseInt(value, 10))
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 20, default: 20 })
  @IsOptional()
  @Transform(({ value }) => parseInt(value, 10))
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ example: 'onboarding' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({
    example: '550e8400-e29b-41d4-a716-446655440020',
    description: 'Filtra fluxos vinculados a uma campanha especifica',
  })
  @IsOptional()
  @IsUUID()
  campaignId?: string;

  @ApiPropertyOptional({ enum: FLOW_SORT_BY_FIELDS, example: 'createdAt' })
  @IsOptional()
  @IsIn(FLOW_SORT_BY_FIELDS)
  sortBy?: FlowSortByField;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], example: 'desc' })
  @IsOptional()
  @IsEnum(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}
