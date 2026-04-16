import { Controller, Get, Post, Body, Param, Headers, HttpCode, HttpStatus, Redirect } from '@nestjs/common';
import {
  ApiSecurity,
  ApiBody,
  ApiCreatedResponse,
  ApiFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { UnsubscribeService } from './unsubscribe.service';
import { Public } from '../../auth/decorators/public.decorator';

@ApiTags('Unsubscribe')
@ApiSecurity('x-api-key')
@Controller('unsubscribe')
export class UnsubscribeController {
  constructor(
    private readonly unsubscribeService: UnsubscribeService,
    private readonly configService: ConfigService,
  ) {}

  @ApiOperation({
    summary: 'Processa unsubscribe por link e redireciona para o front',
    description: 'Endpoint publico (nao requer API key). Redireciona para UNSUBSCRIBE_REDIRECT_URL com ?success=true ou ?success=false&reason=...',
  })
  @ApiParam({ name: 'token', description: 'Token de descadastro' })
  @ApiFoundResponse({ description: 'Redireciona para o front com resultado do descadastro' })
  @Public()
  @Redirect()
  @Get(':token')
  async processUnsubscribeByLink(
    @Param('token') token: string,
    @Headers('x-forwarded-for') forwardedFor?: string,
    @Headers('x-real-ip') realIp?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const redirectBase = this.configService.get<string>('UNSUBSCRIBE_REDIRECT_URL', 'http://localhost:3001/unsubscribed');
    const ipAddress = forwardedFor?.split(',')[0] || realIp || '0.0.0.0';
    const userAgentValue = userAgent || 'Unknown';

    try {
      await this.unsubscribeService.processUnsubscribeFromToken(token, ipAddress, userAgentValue);
      return { url: `${redirectBase}?success=true`, statusCode: 302 };
    } catch {
      return { url: `${redirectBase}?success=false&reason=token_invalido`, statusCode: 302 };
    }
  }

  @ApiOperation({ summary: 'Adiciona contato na suppression list' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['type', 'reason'],
      properties: {
        email: { type: 'string', example: 'cliente@example.com' },
        phone: { type: 'string', example: '+5511999990001' },
        deviceId: { type: 'string', example: 'device-abc-123' },
        type: { type: 'string', enum: ['EMAIL', 'SMS', 'PUSH'] },
        reason: { type: 'string', enum: ['BOUNCE', 'COMPLAINT', 'UNSUBSCRIBE', 'BLOCKED', 'MANUAL'] },
        campaignId: { type: 'string', example: '550e8400-e29b-41d4-a716-446655440000' },
        metadata: { type: 'object', additionalProperties: true },
      },
    },
  })
  @ApiCreatedResponse({ description: 'Contato adicionado na suppression list' })
  @Post('suppression')
  @HttpCode(HttpStatus.CREATED)
  async addToSuppressionList(
    @Body()
    body: {
      email?: string;
      phone?: string;
      deviceId?: string;
      type: 'EMAIL' | 'SMS' | 'PUSH';
      reason: 'BOUNCE' | 'COMPLAINT' | 'UNSUBSCRIBE' | 'BLOCKED' | 'MANUAL';
      campaignId?: string;
      metadata?: Record<string, any>;
    },
  ) {
    return this.unsubscribeService.addToSuppressionList(body);
  }

  @ApiOperation({ summary: 'Remove item da suppression list' })
  @ApiParam({ name: 'id', description: 'ID do item de supressao' })
  @ApiOkResponse({ description: 'Item removido da suppression list' })
  @Post('suppression/:id/remove')
  async removeFromSuppressionList(@Param('id') id: string) {
    return this.unsubscribeService.removeFromSuppressionList(id);
  }
}
