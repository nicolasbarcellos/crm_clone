import {
  FlowStep,
  FlowStepType,
  DelayStep,
  ActionStep,
  SendEmailStep,
  SendSmsStep,
  SendPushStep,
  WebhookStep,
} from '../interfaces/flow-steps.interface';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isFlowStep(step: unknown): step is FlowStep {
  if (!isObject(step) || typeof step.id !== 'string' || typeof step.name !== 'string') {
    return false;
  }

  if (step.type === FlowStepType.DELAY) {
    return typeof step.durationInMinutes === 'number';
  }

  if (step.type === FlowStepType.SEND_EMAIL) {
    return typeof step.templateId === 'string' && step.templateId.length > 0;
  }

  if (step.type === FlowStepType.SEND_SMS) {
    return typeof step.message === 'string'
      && step.message.length > 0;
  }

  if (step.type === FlowStepType.SEND_PUSH) {
    return typeof step.message === 'string'
      && step.message.length > 0
      && typeof step.title === 'string'
      && step.title.length > 0;
  }

  if (step.type === FlowStepType.WEBHOOK) {
    return typeof step.integrationUrl === 'string' && step.integrationUrl.length > 0;
  }

  return false;
}

export function isDelayStep(step: unknown): step is DelayStep {
  return isObject(step) && step.type === FlowStepType.DELAY;
}

export function isActionStep(step: unknown): step is ActionStep {
  return isObject(step) && (
    step.type === FlowStepType.SEND_EMAIL ||
    step.type === FlowStepType.SEND_SMS ||
    step.type === FlowStepType.SEND_PUSH ||
    step.type === FlowStepType.WEBHOOK
  );
}

export function isSendEmailStep(step: unknown): step is SendEmailStep {
  return isObject(step)
    && step.type === FlowStepType.SEND_EMAIL
    && typeof step.templateId === 'string'
    && step.templateId.length > 0;
}

export function isSendSmsStep(step: unknown): step is SendSmsStep {
  return isObject(step)
    && step.type === FlowStepType.SEND_SMS
    && typeof step.message === 'string'
    && step.message.length > 0;
}

export function isSendPushStep(step: unknown): step is SendPushStep {
  return isObject(step)
    && step.type === FlowStepType.SEND_PUSH
    && typeof step.message === 'string'
    && step.message.length > 0
    && typeof step.title === 'string'
    && step.title.length > 0;
}

export function isWebhookStep(step: unknown): step is WebhookStep {
  return isObject(step)
    && step.type === FlowStepType.WEBHOOK
    && typeof step.integrationUrl === 'string'
    && step.integrationUrl.length > 0;
}
