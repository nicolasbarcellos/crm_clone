interface PrismaErrorLike {
  code?: unknown;
}

function isPrismaErrorLike(error: unknown): error is PrismaErrorLike {
  return typeof error === 'object' && error !== null;
}

export function hasPrismaErrorCode(error: unknown, code: string): boolean {
  if (!isPrismaErrorLike(error)) {
    return false;
  }

  return error.code === code;
}

export function isPrismaUniqueConstraintError(error: unknown): boolean {
  return hasPrismaErrorCode(error, 'P2002');
}
