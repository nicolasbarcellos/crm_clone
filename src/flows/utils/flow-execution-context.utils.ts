import { Prisma } from '@prisma/client';

export function parseFlowExecutionContext(
  contextData: Prisma.JsonValue | null,
): Record<string, unknown> {
  if (contextData && typeof contextData === 'object' && !Array.isArray(contextData)) {
    return contextData as Record<string, unknown>;
  }

  return {};
}

export function resolveFlowStepsFromSnapshot(
  steps: Prisma.JsonValue | null | undefined,
): Prisma.JsonArray | null {
  if (!steps) {
    return null;
  }

  return Array.isArray(steps) ? steps : null;
}
