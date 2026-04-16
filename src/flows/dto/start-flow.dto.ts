import { IsString, IsNotEmpty, IsOptional, IsObject } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class StartFlowDto {
  @ApiProperty({ example: 'cliente@example.com' })
  @IsString()
  @IsNotEmpty()
  recipient: string;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    example: {
      firstName: 'Pedro',
      phoneP: '+5511999999999',
      playerIdP: '12345',
    },
    description: 'Dados de contexto para placeholders dos steps. Para SEND_SMS, phoneP e obrigatorio. Para SEND_PUSH, playerIdP e obrigatorio.',
  })
  @IsObject()
  @IsOptional()
  context?: Record<string, unknown>;
}
