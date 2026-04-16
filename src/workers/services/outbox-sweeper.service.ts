import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../database/prisma/prisma.service';
import { EmailQueue } from '../../queues/email.queue';
import { SmsQueue } from '../../queues/sms.queue';
import { PushQueue } from '../../queues/push.queue';

@Injectable()
export class OutboxSweeperService {
  private readonly logger = new Logger(OutboxSweeperService.name);
  private readonly STALE_THRESHOLD_MINUTES = 5;
  private readonly MAX_MESSAGES_PER_SWEEP = 100;

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailQueue: EmailQueue,
    private readonly smsQueue: SmsQueue,
    private readonly pushQueue: PushQueue,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async sweepStaleMessages() {
    const staleDate = new Date(Date.now() - this.STALE_THRESHOLD_MINUTES * 60 * 1000);

    const staleMessages = await this.prisma.messageQueue.findMany({
      where: {
        status: 'PENDING',
        createdAt: { lt: staleDate },
      },
      take: this.MAX_MESSAGES_PER_SWEEP,
      orderBy: { createdAt: 'asc' },
    });

    if (staleMessages.length === 0) {
      return;
    }

    this.logger.log(`Found ${staleMessages.length} stale PENDING messages to requeue`);

    for (const message of staleMessages) {
      await this.requeueMessage(message);
    }
  }

  private async requeueMessage(message: any) {
    try {
      const job = { messageQueueId: message.id };

      switch (message.channel) {
        case 'EMAIL':
          await this.emailQueue.addEmailJob(job);
          break;
        case 'SMS':
          await this.smsQueue.addSmsJob(job);
          break;
        case 'PUSH':
          await this.pushQueue.addPushJob(job);
          break;
      }

      this.logger.log(`Requeued stale message ${message.id} (${message.channel})`);
    } catch (error) {
      this.logger.error(`Failed to requeue message ${message.id}: ${error.message}`);
    }
  }
}
