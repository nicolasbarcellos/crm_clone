import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CampaignType } from '@prisma/client';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class CreateRateLimitDto {
  @ApiProperty({ enum: CampaignType, example: CampaignType.EMAIL })
  @IsEnum(CampaignType)
  type: CampaignType;

  @ApiPropertyOptional({ example: 'EMAIL', default: 'EMAIL' })
  @IsOptional()
  @IsString()
  channel?: string;

  @ApiProperty({ example: 90, minimum: 1 })
  @IsInt()
  @Min(1)
  maxPerSecond: number;

  @ApiProperty({ example: 5400, minimum: 1 })
  @IsInt()
  @Min(1)
  maxPerMinute: number;

  @ApiProperty({ example: 50000, minimum: 1 })
  @IsInt()
  @Min(1)
  maxPerDay: number;

  @ApiPropertyOptional({ example: 'us-east-1', default: 'us-east-1' })
  @IsOptional()
  @IsString()
  awsRegion?: string;

  @ApiPropertyOptional({ example: false, default: false })
  @IsOptional()
  @IsBoolean()
  isSandbox?: boolean;

  @ApiPropertyOptional({ example: true, default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
