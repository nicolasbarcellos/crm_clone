import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CampaignType } from '@prisma/client';
import { PrismaService } from '../database/prisma/prisma.service';
import { RateLimitValidator } from '../common/helpers/rate-limit-validator';
import { BaseMessageQueue } from './base-message.queue';

export interface PushQueueJob {
  messageQueueId: string;
}

@Injectable()
export class PushQueue extends BaseMessageQueue<PushQueueJob> {
  constructor(
    configService: ConfigService,
    prisma: PrismaService,
    rateLimitValidator: RateLimitValidator,
  ) {
    super(configService, prisma, rateLimitValidator, CampaignType.PUSH, 'push', 'send-push', PushQueue.name, {
      attempts: 3,
      backoff: {
        type: 'fixed',
        delay: 300000,
      },
    });
  }

  async addPushJob(job: PushQueueJob, options?: { delay?: number; priority?: number }) {
    return await this.addJob(job, options);
  }

  async addBulkPushJobs(jobs: PushQueueJob[]) {
    return await this.addBulkJobs(jobs);
  }
}
