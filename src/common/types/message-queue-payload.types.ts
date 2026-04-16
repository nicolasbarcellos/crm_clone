export interface RenderedContentPayload {
  html: string;
  text: string;
}

export interface TemplateSnapshotPayload {
  id: string;
  name: string;
  subject: string | null;
}

export interface TemplatedMessagePayload {
  variables: Record<string, unknown>;
  renderedContent: RenderedContentPayload;
  template: TemplateSnapshotPayload;
  unsubscribeUrl?: string;
}

export interface PushMessagePayload {
  targetArn: string;
  message: string;
  title?: string;
  data?: Record<string, string>;
}

export interface HttpChannelPayload {
  url?: string;
  message: string;
  body?: Record<string, unknown>;
  externalId?: string;
}
