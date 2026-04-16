import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsObject, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateAudienceDto {
  @ApiProperty({ example: 'Usuarios convertidos onboarding' })
  @IsString()
  @MinLength(1)
  name: string;

  @ApiPropertyOptional({ example: 'Segmento para campanhas de ativacao com regras de evento' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: true, default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    example: {
      operator: 'AND',
      conditions: [
        {
          type: 'event',
          name: 'user_registered',
          converted: true,
        },
      ],
    },
    description: 'JSON com as regras do Query Builder visual para segmentacao da audiencia',
  })
  @IsObject()
  rules: Record<string, unknown>;
}
