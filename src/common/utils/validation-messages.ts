import { ValidationError } from '@nestjs/common';

export function flattenValidationErrors(
  errors: ValidationError[],
  parentPath = '',
): Array<{ field: string; constraints: Record<string, string> }> {
  const flattened: Array<{ field: string; constraints: Record<string, string> }> = [];

  for (const error of errors) {
    const fieldPath = parentPath ? `${parentPath}.${error.property}` : error.property;

    if (error.constraints) {
      flattened.push({
        field: fieldPath,
        constraints: error.constraints,
      });
    }

    if (error.children && error.children.length > 0) {
      flattened.push(...flattenValidationErrors(error.children, fieldPath));
    }
  }

  return flattened;
}

export function toPtBrValidationMessages(errors: ValidationError[]): string[] {
  const constraintMessages: Record<string, (field: string) => string> = {
    isNotEmpty: (field) => `O campo ${field} e obrigatorio`,
    isString: (field) => `O campo ${field} deve ser uma string`,
    isBoolean: (field) => `O campo ${field} deve ser booleano`,
    isNumber: (field) => `O campo ${field} deve ser numerico`,
    isInt: (field) => `O campo ${field} deve ser um numero inteiro`,
    min: (field) => `O campo ${field} deve respeitar o valor minimo permitido`,
    minLength: (field) => `O campo ${field} deve respeitar o tamanho minimo permitido`,
    isEnum: (field) => `O campo ${field} possui um valor invalido`,
    isUUID: (field) => `O campo ${field} deve ser um UUID valido`,
    isObject: (field) => `O campo ${field} deve ser um objeto`,
    isArray: (field) => `O campo ${field} deve ser um array`,
    arrayMinSize: (field) => `O campo ${field} deve possuir ao menos um item`,
    isOptional: (field) => `O campo ${field} e opcional`,
    whitelistValidation: (field) => `O campo ${field} nao e permitido`,
  };

  const flattened = flattenValidationErrors(errors);
  const messages: string[] = [];

  for (const item of flattened) {
    for (const [constraintKey, fallbackMessage] of Object.entries(item.constraints)) {
      const normalizedMessage = constraintMessages[constraintKey]
        ? constraintMessages[constraintKey](item.field)
        : fallbackMessage;

      messages.push(normalizedMessage);
    }
  }

  return [...new Set(messages)];
}
