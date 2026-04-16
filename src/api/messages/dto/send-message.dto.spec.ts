/// <reference types="jest" />
import { validate } from 'class-validator';
import { MessageChannel, SendMessageDto } from './send-message.dto';

describe('SendMessageDto', () => {
  const createDto = (payload: Partial<SendMessageDto>): SendMessageDto =>
    Object.assign(new SendMessageDto(), payload);

  it('channel=PUSH, sem title deve conter erro em title', async () => {
    const dto = createDto({
      channel: MessageChannel.PUSH,
      recipient: 'cliente@example.com',
      message: 'Mensagem push',
      // title ausente
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'title')).toBe(true);
  });

  it("channel=PUSH, com title='Novidade' deve passar sem erros", async () => {
    const dto = createDto({
      channel: MessageChannel.PUSH,
      recipient: 'cliente@example.com',
      message: 'Mensagem push',
      title: 'Novidade',
    });

    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
  });

  it("channel=SMS, sem title, com message='Oi' deve passar sem erros", async () => {
    const dto = createDto({
      channel: MessageChannel.SMS,
      recipient: '5511999999999',
      message: 'Oi',
    });

    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
  });

  it('channel=EMAIL, com templateId valido, sem title deve passar sem erros', async () => {
    const dto = createDto({
      channel: MessageChannel.EMAIL,
      recipient: 'cliente@example.com',
      templateId: '550e8400-e29b-41d4-a716-446655440000',
    });

    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
  });
});
