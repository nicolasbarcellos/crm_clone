import { IsObject, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RenderTemplateDto {
  @ApiProperty({ type: 'object', additionalProperties: true, example: { name: 'Pedro' } })
  @IsObject()
  data: Record<string, any>;

  @ApiPropertyOptional({ enum: ['html', 'text'], example: 'html' })
  @IsOptional()
  format?: 'html' | 'text';
}
