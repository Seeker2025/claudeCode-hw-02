# mediateka-api

REST API for personal media lists. No frontend. Setup and curl examples are in `README.md`.

## Docs

- `PRD.md`: product scope, business rules and open questions. Read it before you add or change a feature, an endpoint, validation, or anything that touches status, rating or completion date.
- `ROADMAP.md`: planned tasks in priority order. Read it when you choose the next task or start one from the list.
- `specs/`: one file per feature: what it must do, edge cases, scope and open questions. Read the feature's spec before you plan, build, test or change that feature.
- `docs/openapi.yaml`: OpenAPI description of the API, shown at `/docs`. Update it in the same change whenever you add, change or remove an endpoint, its validation or its responses.

## Reuse these

Extend the existing helper or schema before writing a new one.

| Need                                       | Use                                                                                     | Where                                                    |
| ------------------------------------------ | --------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Validate body, query or params             | `validate({ body, query, params })`                                                     | `src/middleware/validate.ts`                             |
| Require a logged-in user                   | `authenticate`, then `getAuthUser(res)` in the controller                               | `src/middleware/authenticate.ts`                         |
| Read, set or clear the session cookie      | `readSessionToken`, `setSessionCookie`, `clearSessionCookie`                            | `src/middleware/authenticate.ts`                         |
| Hash a session token                       | `hashToken`                                                                             | `src/helpers/hash-token.ts`                              |
| Compute status, rating and completion date | `applyCompletionRule(current, changes, now)`                                            | `src/media/completion-rule.ts`                           |
| Validate a media type, status or rating    | `mediaTypeSchema`, `mediaStatusSchema`, `ratingSchema`                                  | `src/media/media.schema.ts`                              |
| Validate media requests                    | `createMediaSchema`, `updateMediaSchema`, `listMediaQuerySchema`, `mediaIdParamsSchema` | `src/media/media.schema.ts`                              |
| Validate auth requests                     | `registerSchema`, `loginSchema`                                                         | `src/auth/auth.schema.ts`                                |
| Choose the media fields a response returns | `mediaSelect` (private to the service)                                                  | `src/media/media.service.ts`                             |
| Return an error                            | Throw `createError(status, message)` from `http-errors`, or a `ZodError` for a field    | `src/middleware/error-handler.ts` formats both           |
| Access the database, env or logs           | `prisma`, `env`, `logger`                                                               | `src/db/prisma.ts`, `src/config/env.ts`, `src/logger.ts` |

## Checks

Run all four after every change:

```sh
npm run lint
npm run typecheck
npm run format:check
npm test
```

## Pitfalls

- **Databases:** `npm run db:reset` erases `dev.db`, so ask the user before running it. `npm test` is safe for `dev.db`: it deletes and recreates only `test.db`. Run one `npm test` at a time, because all runs share that file.
- **Validated input:** read parsed query and params from `res.locals.query` and `res.locals.params`. `req.query` and `req.params` stay raw. Only `req.body` is replaced with the parsed value.
- **Unknown fields:** body schemas are strict and return 400. `listMediaQuerySchema` is not strict, so an unsupported parameter such as `?type=book` is silently ignored and the full list comes back.
- **Completion rule:** neither the Zod schemas nor the database enforce the link between status, rating and `completedAt`. Pass every status or rating write through `applyCompletionRule`. `prisma/seed.ts` has its own copy of the rule, so update both.
- **Ownership:** put `userId` in the `where` of every media query. Another user's item returns 404, the same as a missing one.
- **TypeScript runs directly in Node, with no build:** write relative imports with the `.ts` extension, and use only erasable syntax (union types or `as const` objects in place of `enum`, explicit fields in place of parameter properties).
- **Generated client:** `generated/` is git-ignored Prisma output. Change `prisma/schema.prisma` instead.
