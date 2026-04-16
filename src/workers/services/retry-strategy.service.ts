import { Injectable, Logger } from '@nestjs/common';
import { CampaignType } from '@prisma/client';

export interface RetryConfig {
  maxAttempts: number;
  baseDelay: number;
  maxDelay: number;
  backoffFactor: number;
}

export interface RetryDecision {
  shouldRetry: boolean;
  delay: number;
  attemptNumber: number;
  reason?: string;
}

export enum ErrorType {
  THROTTLING = 'THROTTLING',
  SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE',
  TEMPORARY_FAILURE = 'TEMPORARY_FAILURE',
  PERMANENT_ERROR = 'PERMANENT_ERROR',
  NETWORK_ERROR = 'NETWORK_ERROR',
  UNKNOWN = 'UNKNOWN',
}

@Injectable()
export class RetryStrategyService {
  private readonly logger = new Logger(RetryStrategyService.name);

  private readonly defaultRetryConfigs: Map<CampaignType, RetryConfig> = new Map([
    [CampaignType.EMAIL, { maxAttempts: 3, baseDelay: 2000, maxDelay: 30000, backoffFactor: 2 }],
    [CampaignType.SMS, { maxAttempts: 3, baseDelay: 1000, maxDelay: 15000, backoffFactor: 2 }],
    [CampaignType.PUSH, { maxAttempts: 3, baseDelay: 1000, maxDelay: 10000, backoffFactor: 2 }],
  ]);

  private readonly errorTypePatterns: Map<ErrorType, RegExp[]> = new Map([
    [ErrorType.THROTTLING, [/throttle/i, /rate.*limit/i, /quota/i, /too.*many.*requests/i]],
    [ErrorType.SERVICE_UNAVAILABLE, [/service.*unavailable/i, /internal.*error/i, /temporarily.*unavailable/i]],
    [ErrorType.TEMPORARY_FAILURE, [/timeout/i, /connection/i, /network/i, /temporary/i]],
    [ErrorType.NETWORK_ERROR, [/econnrefused/i, /enotfound/i, /etimedout/i, /econnreset/i]],
    [
      ErrorType.PERMANENT_ERROR,
      [/invalid/i, /not.*found/i, /forbidden/i, /access.*denied/i, /bounced/i, /rejected/i],
    ],
  ]);

  getRetryConfig(type: CampaignType): RetryConfig {
    return this.defaultRetryConfigs.get(type) || {
      maxAttempts: 3,
      baseDelay: 2000,
      maxDelay: 30000,
      backoffFactor: 2,
    };
  }

  classifyError(error: any): ErrorType {
    const errorMessage = error.message?.toLowerCase() || '';
    const errorCode = error.code?.toLowerCase() || '';

    for (const [errorType, patterns] of this.errorTypePatterns.entries()) {
      for (const pattern of patterns) {
        if (pattern.test(errorMessage) || pattern.test(errorCode)) {
          return errorType;
        }
      }
    }

    return ErrorType.UNKNOWN;
  }

  shouldRetry(
    type: CampaignType,
    attemptNumber: number,
    error: any,
    maxAttempts?: number,
  ): RetryDecision {
    const config = this.getRetryConfig(type);
    const maxRetries = maxAttempts || config.maxAttempts;

    if (attemptNumber >= maxRetries) {
      this.logger.debug(`Max retries (${maxRetries}) exceeded for ${type}`);
      return {
        shouldRetry: false,
        delay: 0,
        attemptNumber,
        reason: 'max_retries_exceeded',
      };
    }

    const errorType = this.classifyError(error);

    if (errorType === ErrorType.PERMANENT_ERROR) {
      this.logger.debug(`Permanent error for ${type}, will not retry: ${error.message}`);
      return {
        shouldRetry: false,
        delay: 0,
        attemptNumber,
        reason: 'permanent_error',
      };
    }

    const delay = this.calculateRetryDelay(type, attemptNumber, errorType);

    this.logger.debug(
      `Retry decision for ${type}: attempt ${attemptNumber + 1}/${maxRetries}, delay ${delay}ms, error type ${errorType}`,
    );

    return {
      shouldRetry: true,
      delay,
      attemptNumber: attemptNumber + 1,
    };
  }

  private calculateRetryDelay(type: CampaignType, attemptNumber: number, errorType: ErrorType): number {
    const config = this.getRetryConfig(type);
    const adjustedBaseDelay = this.getAdjustedBaseDelay(errorType, config.baseDelay);

    const exponentialDelay = adjustedBaseDelay * Math.pow(config.backoffFactor, attemptNumber);

    const jitter = Math.random() * 0.2 * exponentialDelay;

    const totalDelay = exponentialDelay + jitter;

    return Math.min(Math.floor(totalDelay), config.maxDelay);
  }

  private getAdjustedBaseDelay(errorType: ErrorType, baseDelay: number): number {
    switch (errorType) {
      case ErrorType.THROTTLING:
        return baseDelay * 5;
      case ErrorType.SERVICE_UNAVAILABLE:
        return baseDelay * 2;
      case ErrorType.NETWORK_ERROR:
        return baseDelay * 3;
      case ErrorType.TEMPORARY_FAILURE:
      case ErrorType.UNKNOWN:
      default:
        return baseDelay;
    }
  }

  getNextRetryAt(delay: number): Date {
    return new Date(Date.now() + delay);
  }

  async handleRetry(
    type: CampaignType,
    messageLogId: string,
    attemptNumber: number,
    error: any,
    maxAttempts?: number,
  ): Promise<{ shouldRetry: boolean; delay: number; nextRetryAt?: Date; reason?: string }> {
    const decision = this.shouldRetry(type, attemptNumber, error, maxAttempts);

    if (decision.shouldRetry) {
      const nextRetryAt = this.getNextRetryAt(decision.delay);

      this.logger.log({
        event: 'RETRY_SCHEDULED',
        type,
        messageLogId,
        attemptNumber: decision.attemptNumber,
        maxAttempts: maxAttempts || this.getRetryConfig(type).maxAttempts,
        delay: decision.delay,
        nextRetryAt: nextRetryAt.toISOString(),
        errorMessage: error.message,
        errorCode: error.code,
      });

      return {
        shouldRetry: true,
        delay: decision.delay,
        nextRetryAt,
      };
    }

    this.logger.log({
      event: 'RETRY_ABANDONED',
      type,
      messageLogId,
      attemptNumber: decision.attemptNumber,
      maxAttempts: maxAttempts || this.getRetryConfig(type).maxAttempts,
      reason: decision.reason,
      errorMessage: error.message,
      errorCode: error.code,
    });

    return {
      shouldRetry: false,
      delay: 0,
      reason: decision.reason,
    };
  }
}
