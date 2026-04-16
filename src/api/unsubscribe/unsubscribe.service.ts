import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';
import { TokenUtils } from '../../common/utils/token.utils';
import { isPrismaUniqueConstraintError } from '../../common/utils/prisma-error.utils';

@Injectable()
export class UnsubscribeService {
  private readonly logger = new Logger(UnsubscribeService.name);

  constructor(private readonly prisma: PrismaService) {}

  async processUnsubscribeFromToken(
    token: string,
    ipAddress: string,
    userAgent: string,
  ): Promise<{ success: boolean; message: string }> {
    const validation = TokenUtils.validateUnsubscribeToken(token);
    if (!validation.valid || !validation.payload?.email) {
      throw new BadRequestException('Token invalido ou expirado');
    }

    const payload = validation.payload;

    await this.prisma.suppressionList.upsert({
      where: { email: payload.email },
      create: {
        email: payload.email,
        type: 'EMAIL',
        reason: 'UNSUBSCRIBE',
        unsubscribedAt: new Date(),
      },
      update: {
        updatedAt: new Date(),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'UNSUBSCRIBE',
        entityType: 'SuppressionList',
        metadata: {
          email: payload.email,
          source: 'link',
        },
        ipAddress,
        userAgent,
      },
    });

    return {
      success: true,
      message: 'Descadastro realizado com sucesso',
    };
  }

  async addToSuppressionList(
    payload: {
      email?: string;
      phone?: string;
      deviceId?: string;
      type: 'EMAIL' | 'SMS' | 'PUSH';
      reason: 'BOUNCE' | 'COMPLAINT' | 'UNSUBSCRIBE' | 'BLOCKED' | 'MANUAL';
      campaignId?: string;
      metadata?: Record<string, any>;
    },
  ) {
    try {
      const suppression = await this.prisma.suppressionList.create({
        data: {
          email: payload.email,
          phone: payload.phone,
          deviceId: payload.deviceId,
          type: payload.type,
          reason: payload.reason,
          campaignId: payload.campaignId,
          metadata: payload.metadata,
        },
      });

      this.logger.log(`Added to suppression list: ${payload.email || payload.phone || payload.deviceId}`);
      return suppression;
    } catch (error) {
      if (isPrismaUniqueConstraintError(error)) {
        const existing = await this.prisma.suppressionList.findUnique({
          where: {
            email: payload.email || undefined,
            phone: payload.phone || undefined,
            deviceId: payload.deviceId || undefined,
          },
        });

        return existing;
      }
      throw error;
    }
  }

  async removeFromSuppressionList(id: string) {
    const suppression = await this.prisma.suppressionList.findUnique({
      where: { id },
    });

    if (!suppression) {
      throw new NotFoundException(`Entrada da lista de supressao com ID ${id} nao encontrada`);
    }

    await this.prisma.suppressionList.delete({
      where: { id },
    });

    this.logger.log(`Removed from suppression list: ${id}`);
    return { success: true };
  }
}
