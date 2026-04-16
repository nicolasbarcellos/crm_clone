/// <reference types="jest" />
import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiKeyAuthGuard } from './api-key-auth.guard';

function createExecutionContext(headers: Record<string, unknown> = {}): ExecutionContext {
  const request: Record<string, unknown> = {
    headers,
  };

  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
    getHandler: () => jest.fn(),
    getClass: () => class TestController {},
  } as unknown as ExecutionContext;
}

describe('ApiKeyAuthGuard', () => {
  let reflector: { getAllAndOverride: jest.Mock };
  let configService: { get: jest.Mock };
  let guard: ApiKeyAuthGuard;

  beforeEach(() => {
    reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(false),
    };
    configService = {
      get: jest.fn().mockReturnValue('secret-api-key'),
    };

    guard = new ApiKeyAuthGuard(
      reflector as unknown as Reflector,
      configService as unknown as ConfigService,
    );
  });

  it('chave correta deve retornar true', () => {
    const context = createExecutionContext({ 'x-api-key': 'secret-api-key' });

    const result = guard.canActivate(context);

    expect(result).toBe(true);
    expect(configService.get).toHaveBeenCalledWith('API_KEY');
  });

  it('sem chave deve lancar UnauthorizedException', () => {
    const context = createExecutionContext();

    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
  });

  it('chave errada deve lancar UnauthorizedException', () => {
    const context = createExecutionContext({ 'x-api-key': 'wrong-key' });

    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
  });

  it('rota publica deve retornar true', () => {
    reflector.getAllAndOverride.mockReturnValue(true);
    const context = createExecutionContext();

    const result = guard.canActivate(context);

    expect(result).toBe(true);
    expect(configService.get).not.toHaveBeenCalled();
  });
});
