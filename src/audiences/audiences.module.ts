import { Module } from '@nestjs/common';
import { PrismaModule } from '../database/prisma/prisma.module';
import { PlayersDatabaseService } from '../integrations/players/players-database.service';
import { RateLimitConfigModule } from '../rate-limit-config/rate-limit-config.module';
import { AudiencesController } from './audiences.controller';
import { AudiencesService } from './audiences.service';

@Module({
  imports: [PrismaModule, RateLimitConfigModule],
  controllers: [AudiencesController],
  providers: [AudiencesService, PlayersDatabaseService],
  exports: [AudiencesService],
})
export class AudiencesModule {}
