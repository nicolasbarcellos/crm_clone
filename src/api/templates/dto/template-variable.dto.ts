import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class TemplateVariableDto {
  @ApiProperty({ example: 'nameP' })
  key: string;

  @ApiProperty({ example: 'Nome do Jogador' })
  label: string;

  @ApiProperty({ example: 'Dados Pessoais' })
  category: string;

  @ApiPropertyOptional({ example: 'Jogador' })
  fallback?: string;

  @ApiPropertyOptional({ example: 'Breno Stabile' })
  example?: string;
}
