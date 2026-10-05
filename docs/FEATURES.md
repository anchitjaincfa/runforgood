# Feature matrix
The single source of truth is `src/contract/features.ts` (route, actors, operations, owner, tier, states, preview behaviour, acceptance id). Tests in `tests/contract/contract.test.ts` fail if a feature references a missing route/operation, or an operation has no feature. Operations: `src/contract/operations.ts`. Authorization: `AUTHZ.md`.
