import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsIn, IsOptional, IsString, Max, Min } from 'class-validator';

export const AUDIENCE_SORT_BY_FIELDS = ['createdAt', 'updatedAt', 'name'] as const;
export type AudienceSortByField = (typeof AUDIENCE_SORT_BY_FIELDS)[number];

export class QueryAudienceDto {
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

  @ApiPropertyOptional({ example: 'VIP' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) {
      return true;
    }

    if (value === 'false' || value === false) {
      return false;
    }

    return value;
  })
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ enum: AUDIENCE_SORT_BY_FIELDS, example: 'createdAt' })
  @IsOptional()
  @IsIn(AUDIENCE_SORT_BY_FIELDS)
  sortBy?: AudienceSortByField;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], example: 'desc' })
  @IsOptional()
  @IsEnum(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}
