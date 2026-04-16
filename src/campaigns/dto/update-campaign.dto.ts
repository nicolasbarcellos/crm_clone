import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { CreateCampaignDto } from './create-campaign.dto';

export enum CampaignActivationStatusDto {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

export class UpdateCampaignDto extends PartialType(
  OmitType(CreateCampaignDto, ['type'] as const),
) {
  @ApiPropertyOptional({
    description: 'Controla ativacao da campanha. active = ativar, inactive = desativar.',
    enum: CampaignActivationStatusDto,
    example: CampaignActivationStatusDto.ACTIVE,
  })
  @IsOptional()
  @IsEnum(CampaignActivationStatusDto)
  status?: CampaignActivationStatusDto;
}
