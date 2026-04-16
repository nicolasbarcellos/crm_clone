import { Prisma } from '@prisma/client';

export function toPrismaJson<T extends Prisma.InputJsonValue>(value: unknown): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function toOptionalPrismaJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  return toPrismaJson<Prisma.InputJsonValue>(value);
}
