import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from '../database/prisma/prisma.module';
import { FlowsModule } from '../flows/flows.module';
import { PlayersDatabaseService } from '../integrations/players/players-database.service';
import { AudienceSyncService } from './audience-sync.service';
import { AudiencesModule } from '../audiences/audiences.module';

@Module({
  imports: [ScheduleModule, PrismaModule, FlowsModule, AudiencesModule],
  providers: [AudienceSyncService, PlayersDatabaseService],
  exports: [AudienceSyncService],
})
export class AudienceSyncModule {}
