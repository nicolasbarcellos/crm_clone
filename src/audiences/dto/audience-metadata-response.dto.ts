import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AudienceMetadataOptionDto {
  @ApiProperty()
  label: string;

  @ApiProperty()
  value: string;

  @ApiPropertyOptional({
    description: 'Metadados extras do operador, como unidades disponíveis.',
    example: { units: ['dias', 'semanas', 'meses'] },
  })
  meta?: { units: string[] };
}

export class AudienceMetadataResponseDto {
  @ApiProperty({ type: [AudienceMetadataOptionDto] })
  fields: AudienceMetadataOptionDto[];

  // 👇 A MUDANÇA ESTÁ AQUI 👇
  @ApiProperty({
    description: 'Operadores agrupados por tipo de dado (event, string, number, date, boolean)',
    example: {
      string: [{ label: 'Contém', value: 'contains' }],
      event: [{ label: 'Converteu', value: 'converted' }]
    }
  })
  operators: Record<string, AudienceMetadataOptionDto[]>;

  @ApiProperty({ type: [AudienceMetadataOptionDto] })
  events: AudienceMetadataOptionDto[];
}
