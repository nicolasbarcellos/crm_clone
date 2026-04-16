import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { SendMessageDto } from './dto/send-message.dto';
import { SendMessageResponseDto } from './dto/message-response.dto';
import { MessageDispatchService } from './services/message-dispatch.service';

@Injectable()
export class MessagesService {
  private readonly logger = new Logger(MessagesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly messageDispatchService: MessageDispatchService,
  ) {}

  async sendMessage(dto: SendMessageDto): Promise<SendMessageResponseDto> {
    this.logger.log(`Processing message send request for channel: ${dto.channel}, recipient: ${dto.recipient}`);

    const toResponse = (messageQueue: {
      id: string;
      status: SendMessageResponseDto['status'];
      channel: SendMessageResponseDto['channel'];
      recipient: string;
      createdAt: Date;
    }): SendMessageResponseDto => ({
      messageId: messageQueue.id,
      status: messageQueue.status,
      channel: messageQueue.channel,
      recipient: messageQueue.recipient,
      createdAt: messageQueue.createdAt,
    });

    if (dto.templateId) {
      const { messageQueue } = await this.messageDispatchService.dispatchFromTemplate({
        channel: dto.channel,
        recipient: dto.recipient,
        templateId: dto.templateId,
        variables: dto.variables,
        metadata: dto.metadata,
        campaignId: dto.campaignId,
      });

      return toResponse(messageQueue);
    }

    const { messageQueue } = await this.messageDispatchService.dispatchHttpMessage({
      channel: dto.channel as 'SMS' | 'PUSH',
      recipient: dto.recipient,
      message: dto.message as string,
      body: dto.channel === 'PUSH' ? { roleId: dto.recipient, title: dto.title } : undefined,
      metadata: dto.metadata,
      campaignId: dto.campaignId,
    });

    return toResponse(messageQueue);
  }

  async getMessageStatus(messageId: string): Promise<SendMessageResponseDto> {
    const message = await this.prisma.messageQueue.findUnique({
      where: { id: messageId },
    });

    if (!message) {
      throw new NotFoundException(`Mensagem com ID ${messageId} nao encontrada`);
    }

    return {
      messageId: message.id,
      status: message.status,
      channel: message.channel,
      recipient: message.recipient,
      createdAt: message.createdAt,
    };
  }

}
