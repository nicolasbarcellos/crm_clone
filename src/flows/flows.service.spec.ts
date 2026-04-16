/// <reference types="jest" />
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CampaignFlow, CampaignFlowAudienceMode, CampaignFlowStatus } from '@prisma/client';
import { FlowsService } from './flows.service';

describe('FlowsService - updateFlow status transition', () => {
  let service: FlowsService;
  let prisma: {
    campaignFlow: {
      findUnique: any;
      update: any;
    };
  };

  const buildFlow = (overrides: Partial<CampaignFlow> = {}): CampaignFlow => ({
    id: 'flow-1',
    campaignId: null,
    audienceId: null,
    name: 'Fluxo teste',
    status: CampaignFlowStatus.INACTIVE,
    audienceMode: CampaignFlowAudienceMode.BACKFILL,
    rules: null,
    steps: [],
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  });

  beforeEach(() => {
    prisma = {
      campaignFlow: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };

    service = new FlowsService(
      prisma as any,
      { addFlowExecutionJob: jest.fn() } as any,
      { populateLeadsCache: jest.fn() } as any,
    );
  });

  it('PATCH sem status (apenas name) deve atualizar com sucesso sem validacao de estado', async () => {
    const archivedFlow = buildFlow({
      status: CampaignFlowStatus.ARCHIVED,
      steps: [],
    });
    const updatedFlow = { ...archivedFlow, name: 'Novo nome' };

    prisma.campaignFlow.findUnique.mockResolvedValue(archivedFlow);
    prisma.campaignFlow.update.mockResolvedValue(updatedFlow);

    const result = await service.updateFlow(archivedFlow.id, { name: 'Novo nome' });

    expect(result).toEqual(updatedFlow);
    expect(prisma.campaignFlow.update).toHaveBeenCalledWith({
      where: { id: archivedFlow.id },
      data: { name: 'Novo nome' },
    });
  });

  it('deve ativar flow INACTIVE com steps validos', async () => {
    const flow = buildFlow({
      status: CampaignFlowStatus.INACTIVE,
      steps: [
        {
          id: 'step-1',
          name: 'Enviar email',
          type: 'SEND_EMAIL',
          templateId: 'template-1',
        },
      ],
    });
    const updatedFlow = { ...flow, status: CampaignFlowStatus.ACTIVE };

    prisma.campaignFlow.findUnique.mockResolvedValue(flow);
    prisma.campaignFlow.update.mockResolvedValue(updatedFlow);

    const result = await service.updateFlow(flow.id, { status: CampaignFlowStatus.ACTIVE } as any);

    expect(result).toEqual(updatedFlow);
    expect(prisma.campaignFlow.update).toHaveBeenCalledWith({
      where: { id: flow.id },
      data: { status: CampaignFlowStatus.ACTIVE },
    });
  });

  it('deve lancar BadRequestException ao ativar flow INACTIVE sem steps', async () => {
    const flow = buildFlow({
      status: CampaignFlowStatus.INACTIVE,
      steps: [],
    });

    prisma.campaignFlow.findUnique.mockResolvedValue(flow);

    await expect(service.updateFlow(flow.id, { status: CampaignFlowStatus.ACTIVE } as any)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.campaignFlow.update).not.toHaveBeenCalled();
  });

  it('deve desativar flow ACTIVE com sucesso', async () => {
    const flow = buildFlow({
      status: CampaignFlowStatus.ACTIVE,
      steps: [],
    });
    const updatedFlow = { ...flow, status: CampaignFlowStatus.INACTIVE };

    prisma.campaignFlow.findUnique.mockResolvedValue(flow);
    prisma.campaignFlow.update.mockResolvedValue(updatedFlow);

    const result = await service.updateFlow(flow.id, { status: CampaignFlowStatus.INACTIVE } as any);

    expect(result).toEqual(updatedFlow);
    expect(prisma.campaignFlow.update).toHaveBeenCalledWith({
      where: { id: flow.id },
      data: { status: CampaignFlowStatus.INACTIVE },
    });
  });

  it('deve lancar BadRequestException para qualquer status quando flow esta ARCHIVED', async () => {
    const flow = buildFlow({
      status: CampaignFlowStatus.ARCHIVED,
      steps: [
        {
          id: 'step-1',
          name: 'Enviar email',
          type: 'SEND_EMAIL',
          templateId: 'template-1',
        },
      ],
    });

    prisma.campaignFlow.findUnique.mockResolvedValue(flow);

    await expect(service.updateFlow(flow.id, { status: CampaignFlowStatus.INACTIVE } as any)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.campaignFlow.update).not.toHaveBeenCalled();
  });

  it('findOne deve retornar fluxo quando encontrado', async () => {
    const flow = buildFlow();

    prisma.campaignFlow.findUnique.mockResolvedValue(flow);

    const result = await service.findOne(flow.id);

    expect(result).toEqual(flow);
    expect(prisma.campaignFlow.findUnique).toHaveBeenCalledWith({
      where: { id: flow.id },
      include: { campaign: true, audience: true },
    });
  });

  it('findOne deve lancar NotFoundException quando fluxo nao for encontrado', async () => {
    prisma.campaignFlow.findUnique.mockResolvedValue(null);

    await expect(service.findOne('flow-inexistente')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.campaignFlow.findUnique).toHaveBeenCalledWith({
      where: { id: 'flow-inexistente' },
      include: { campaign: true, audience: true },
    });
  });
});
