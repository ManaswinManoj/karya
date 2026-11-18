# Working on Karya with Claude Code

## Ground rules (Ponytail: github.com/dietrichgebert/ponytail, MIT)
- Make the minimal complete change. Don't refactor beyond the task.
- Never cut validation, security checks or error handling to make something pass.
- Add a test for any risky logic (policy, money, sends, tenancy, learning, outbound URLs).
- Every query filters on `workspace_id`. Add a cross-tenant test for any new endpoint.

## Review before merging (ECC agents/skills: github.com/affaan-m/ecc, MIT)
Run these checklists from ECC on the diff: `security-review`, `typescript-reviewer`, `database-reviewer`, `accessibility`, then `verification-loop`:
`npm test && npm run typecheck && npm run build:web && npm start & npm run test:e2e`

## Where things live
- New automation: add a row in `packages/core/src/templates.ts`. The template test runs it end to end automatically.
- New connector: add a `PROVIDERS` entry and `ACTIONS`, each with a side-effect class, in `packages/core/src/connectors.ts`. Real calls go behind `executeAction` and outbound URLs through `assertPublicUrl`.
- Policy changes go in `packages/core/src/policy.ts`, with tests in `packages/core/test/core.test.ts`.
