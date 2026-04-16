import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsOptional, IsString, Max, Min } from 'class-validator';

export const CAMPAIGN_SORT_BY_FIELDS = ['createdAt', 'updatedAt', 'name'] as const;
export type CampaignSortByField = (typeof CAMPAIGN_SORT_BY_FIELDS)[number];

export class QueryCampaignDto {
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

  @ApiPropertyOptional({ enum: CAMPAIGN_SORT_BY_FIELDS, example: 'createdAt' })
  @IsOptional()
  @IsIn(CAMPAIGN_SORT_BY_FIELDS)
  sortBy?: CampaignSortByField;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], example: 'desc' })
  @IsOptional()
  @IsEnum(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}
