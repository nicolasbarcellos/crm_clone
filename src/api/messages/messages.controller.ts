import { Controller, Post, Body, Get, Param, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiAcceptedResponse, ApiSecurity, ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { MessagesService } from './messages.service';
import { SendMessageDto } from './dto/send-message.dto';
import { SendMessageResponseDto } from './dto/message-response.dto';

@ApiTags('Messages')
@ApiSecurity('x-api-key')
@Controller('messages')
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @ApiOperation({ summary: 'Envia uma mensagem (EMAIL/SMS)' })
  @ApiAcceptedResponse({ type: SendMessageResponseDto })
  @Post('send')
  @HttpCode(HttpStatus.ACCEPTED)
  async send(@Body() dto: SendMessageDto): Promise<SendMessageResponseDto> {
    return await this.messagesService.sendMessage(dto);
  }

  @ApiOperation({ summary: 'Consulta o status de uma mensagem' })
  @ApiParam({ name: 'id', description: 'ID da mensagem' })
  @ApiOkResponse({ type: SendMessageResponseDto })
  @Get(':id/status')
  async getStatus(@Param('id') id: string): Promise<SendMessageResponseDto> {
    return await this.messagesService.getMessageStatus(id);
  }
}
