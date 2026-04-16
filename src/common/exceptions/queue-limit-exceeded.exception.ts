import { HttpException, HttpStatus } from '@nestjs/common';
import { CampaignType } from '@prisma/client';

export interface QueueLimitExceededDetails {
  type: CampaignType;
  reason: string;
  dayUsage: number;
  dayLimit: number;
  minuteUsage?: number;
  minuteLimit?: number;
}

export class QueueLimitExceededException extends HttpException {
  constructor(details: QueueLimitExceededDetails) {
    super(
      {
        message: `Rate limit exceeded for ${details.type}`,
        code: 'QUEUE_LIMIT_EXCEEDED',
        ...details,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}