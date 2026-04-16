import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import { FlowExecutionJob } from './flow-queue';

@Injectable()
export class FlowExecutionQueue {
  private readonly logger = new Logger(FlowExecutionQueue.name);

  constructor(@InjectQueue('flow-execution') private readonly queue: Queue<FlowExecutionJob>) {
    this.logger.log('FlowExecutionQueue initialized');
  }

  async addFlowExecutionJob(job: FlowExecutionJob, options?: { delay?: number }) {
    const { executionId } = job;

    if (!executionId) {
      this.logger.error('Execution ID is required');
      throw new Error('Execution ID is required');
    }

    try {
      const bullJob = await this.queue.add('process-step', {
        executionId,
      }, {
        delay: options?.delay,
      });

      this.logger.log(`Enqueued BullMQ job ${bullJob.id} for FlowExecution ${executionId}`);

      return bullJob;
    } catch (error) {
      this.logger.error(`Failed to add flow execution job for execution ${executionId}: ${error.message}`, error.stack);
      throw error;
    }
  }

  getQueue() {
    return this.queue;
  }
}
