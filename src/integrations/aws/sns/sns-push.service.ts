import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SNSClient, CreatePlatformEndpointCommand, PublishCommand } from '@aws-sdk/client-sns';

@Injectable()
export class SnsPushService {
  private readonly logger = new Logger(SnsPushService.name);
  private readonly client: SNSClient;

  constructor(private readonly configService: ConfigService) {
    this.client = new SNSClient({
      region: this.configService.get<string>('AWS_REGION'),
      credentials: {
        accessKeyId: this.configService.get<string>('AWS_ACCESS_KEY_ID'),
        secretAccessKey: this.configService.get<string>('AWS_SECRET_ACCESS_KEY'),
      },
    });
  }

  async registerDevice(params: {
    token: string;
    platformApplicationArn: string;
    userData?: string;
  }): Promise<{ endpointArn: string }> {
    try {
      const command = new CreatePlatformEndpointCommand({
        PlatformApplicationArn: params.platformApplicationArn,
        Token: params.token,
      });

      const response = await this.client.send(command);
      this.logger.log(`Device registered successfully. EndpointArn: ${response.EndpointArn}`);
      
      return {
        endpointArn: response.EndpointArn,
      };
    } catch (error) {
      this.logger.error('Failed to register device', error);
      throw error;
    }
  }

  async sendPushNotification(params: {
    targetArn: string;
    message: string;
    title?: string;
    data?: Record<string, string>;
  }): Promise<{ messageId: string }> {
    try {
      const payload = {
        GCM: JSON.stringify({
          notification: {
            title: params.title || '',
            body: params.message,
          },
          data: params.data || {},
        }),
        APNS: JSON.stringify({
          aps: {
            alert: {
              title: params.title || '',
              body: params.message,
            },
          },
        }),
        APNS_SANDBOX: JSON.stringify({
          aps: {
            alert: {
              title: params.title || '',
              body: params.message,
            },
          },
        }),
      };

      const command = new PublishCommand({
        TargetArn: params.targetArn,
        MessageStructure: 'json',
        Message: JSON.stringify(payload),
      });

      const response = await this.client.send(command);
      this.logger.log(`Push notification sent successfully. MessageId: ${response.MessageId}`);
      
      return {
        messageId: response.MessageId,
      };
    } catch (error) {
      this.logger.error('Failed to send push notification', error);
      throw error;
    }
  }
}