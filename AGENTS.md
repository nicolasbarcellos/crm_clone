# AI Contribution Rules

## Swagger is mandatory for API changes

Whenever a new HTTP endpoint is created or an existing endpoint is changed, Swagger documentation must be updated in the same task.

Required checklist:

1. Add/adjust Swagger setup in `src/main.ts` only when needed.
2. Decorate controller routes with:
   - `@ApiTags`
   - `@ApiOperation`
   - `@ApiParam` / `@ApiQuery` / `@ApiBody` when applicable
   - `@ApiOkResponse` / `@ApiCreatedResponse` / `@ApiAcceptedResponse` / `@ApiNoContentResponse`
3. For protected routes, document API key security (`x-api-key`) with `@ApiSecurity('x-api-key')`.
4. For public routes, explicitly mark in operation summary/description that no API key is required.
5. Add Swagger metadata to DTO fields using `@ApiProperty` / `@ApiPropertyOptional`.
6. Ensure docs remain valid by running build after changes.

Do not deliver endpoint changes without Swagger updates.
