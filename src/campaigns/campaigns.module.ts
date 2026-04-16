import { Module } from '@nestjs/common';
import { AudiencesModule } from '../audiences/audiences.module';
import { PrismaModule } from '../database/prisma/prisma.module';
import { PlayersDatabaseService } from '../integrations/players/players-database.service';
import { CampaignsController } from './campaigns.controller';
import { CampaignsService } from './campaigns.service';

@Module({
  imports: [PrismaModule, AudiencesModule],
  controllers: [CampaignsController],
  providers: [CampaignsService, PlayersDatabaseService],
  exports: [CampaignsService],
})
export class CampaignsModule {}
