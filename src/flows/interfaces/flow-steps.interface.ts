export enum FlowStepType {
  DELAY = 'DELAY',
  SEND_EMAIL = 'SEND_EMAIL',
  SEND_SMS = 'SEND_SMS',
  SEND_PUSH = 'SEND_PUSH',
  WEBHOOK = 'WEBHOOK',
}

export interface BaseStep {
  id: string;
  type: FlowStepType;
  name: string;
}

export interface DelayStep extends BaseStep {
  type: FlowStepType.DELAY;
  durationInMinutes: number;
}

export interface SendEmailStep extends BaseStep {
  type: FlowStepType.SEND_EMAIL;
  templateId: string;
}

export interface SendSmsStep extends BaseStep {
  type: FlowStepType.SEND_SMS;
  message: string;
}

export interface SendPushStep extends BaseStep {
  type: FlowStepType.SEND_PUSH;
  message: string;
  title: string;
}

export interface WebhookStep extends BaseStep {
  type: FlowStepType.WEBHOOK;
  integrationUrl: string;
}

export type ActionStep = SendEmailStep | SendSmsStep | SendPushStep | WebhookStep;

export type FlowStep = DelayStep | ActionStep;
