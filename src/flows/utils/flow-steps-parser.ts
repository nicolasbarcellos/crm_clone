import { Prisma } from '@prisma/client';
import { FlowStep } from '../interfaces/flow-steps.interface';
import { isFlowStep } from './flow-type-guards';

export function parseFlowSteps(stepsJson: Prisma.JsonValue | unknown): FlowStep[] {
  if (!Array.isArray(stepsJson)) {
    throw new Error('Os steps do fluxo devem ser um array');
  }

  const steps: FlowStep[] = [];

  for (let index = 0; index < stepsJson.length; index++) {
    const step = stepsJson[index];

    if (!isFlowStep(step)) {
      throw new Error(`Step de fluxo invalido no indice ${index}`);
    }

    steps.push(step);
  }

  return steps;
}
