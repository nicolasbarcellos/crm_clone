import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class AttachFlowCampaignDto {
  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440020',
    description: 'ID da campanha do tipo FLOW para vincular ao fluxo',
  })
  @IsUUID()
  campaignId: string;
}
