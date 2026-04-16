import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';

@Injectable()
export class SnsSmsService {
  private readonly logger = new Logger(SnsSmsService.name);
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

  async sendSms(params: {
    phoneNumber: string;
    message: string;
  }): Promise<{ messageId: string }> {
    try {
      const command = new PublishCommand({
        PhoneNumber: params.phoneNumber,
        Message: params.message,
        MessageAttributes: {
          'AWS.SNS.SMS.SMSType': {
            DataType: 'String',
            StringValue: 'Transactional',
          },
        },
      });

      const response = await this.client.send(command);
      this.logger.log(`SMS sent successfully. MessageId: ${response.MessageId}`);
      
      return {
        messageId: response.MessageId,
      };
    } catch (error) {
      this.logger.error('Failed to send SMS', error);
      throw error;
    }
  }
}