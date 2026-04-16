import { ApiProperty } from '@nestjs/swagger';

export class AudienceMetadataOptionDto {
  @ApiProperty({ example: 'User Registered' })
  label: string;

  @ApiProperty({ example: 'user_registered' })
  value: string;
}
