import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CampaignType } from '@prisma/client';
import { PrismaService } from '../database/prisma/prisma.service';
import { RateLimitValidator } from '../common/helpers/rate-limit-validator';
import { BaseMessageQueue } from './base-message.queue';

export interface EmailQueueJob {
  messageQueueId: string;
}

@Injectable()
export class EmailQueue extends BaseMessageQueue<EmailQueueJob> {
  constructor(
    configService: ConfigService,
    prisma: PrismaService,
    rateLimitValidator: RateLimitValidator,
  ) {
    super(configService, prisma, rateLimitValidator, CampaignType.EMAIL, 'email', 'send-email', EmailQueue.name);
  }

  async addEmailJob(job: EmailQueueJob, options?: { delay?: number; priority?: number }) {
    return await this.addJob(job, options);
  }

  async addBulkEmailJobs(jobs: EmailQueueJob[]) {
    return await this.addBulkJobs(jobs);
  }
}
