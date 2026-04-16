# Worker and Processor Module Boundaries

## Goal

Keep dependency ownership explicit and avoid hidden transitive dependencies between Nest modules.

## Rules

1. Domain processors and workers must live in their domain module.
   - Example: flow execution processor belongs to `FlowsModule`.
   - If a class uses domain services (`MessageDispatchService`, `FlowExecutionQueue`, etc.), it should be provided in that domain module.

2. `WorkersModule` is reserved for shared delivery infrastructure.
   - Keep base delivery workers and cross-domain delivery concerns here.
   - Do not register domain orchestration processors here.

3. Import provider owner modules directly.
   - If module A needs a provider from module B, module A must import module B directly.
   - Do not rely on module C importing B unless C intentionally re-exports B as a facade.

4. Avoid duplicate provider registration.
   - A processor or service should be provided in a single owning module.
   - Export only what is intentionally consumed by other modules.

## Pull Request Checklist

- New processor/worker has a clear owning domain module.
- Provider is registered only in its owner module.
- Dependencies are available through direct imports (no accidental transitive DI).
- `npm run build` passes after module wiring changes.
