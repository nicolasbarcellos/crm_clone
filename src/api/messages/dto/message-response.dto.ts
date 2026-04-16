import { ApiProperty } from '@nestjs/swagger';

export class SendMessageResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440010' })
  messageId: string;

  @ApiProperty({ example: 'QUEUED' })
  status: string;

  @ApiProperty({ example: 'EMAIL' })
  channel: string;

  @ApiProperty({ example: 'cliente@example.com' })
  recipient: string;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: Date;
}
