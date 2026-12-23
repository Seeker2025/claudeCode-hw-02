# API documentation

## Goal

Anyone who opens the API documentation can learn how the API works and try it in the browser. The documentation always matches what the API really does.

Two parts:

- **Description**: the OpenAPI file `docs/openapi.yaml`.
- **Page**: a Swagger UI page that shows the description.

## Behavior

The feature is done when every statement below is true.

**Access**

- The page opens at `/docs` without logging in, in every environment, including production.
- The server returns the description as YAML at `/docs/openapi.yaml`, also without logging in.
- The page links to `/docs/openapi.yaml` and shows the same description.
- The page works without internet access: the server that serves the page also serves all its files.
- `README.md` says where to open the page after the server starts (`http://localhost:3000/docs`) and that the demo user can log in there. Its `curl` examples stay.

**Trying requests**

- "Try it out" works for every endpoint and sends requests to the server that served the page.
- After a successful `POST /auth/login` on the page, requests to `/media` from the page run as that user.

**Content**

- The description covers every `/auth` and `/media` endpoint, and only those.
- All text is in English and all example data is fictional.
- The login example is the demo user from `README.md`, so after `npm run db:reset` a local login works without editing the example.
- Each endpoint lists its successful response and every error below that it can return, each with an example:
  - `400`: validation error, with `message` and `errors` by field.
  - `401`: no session or an invalid one; for login, a wrong email or password.
  - `404`: the item does not exist or belongs to another user. The description says that the API does not tell these cases apart.
  - `409`: the email is already taken.
- The introduction describes these errors once, for the whole API:
  - `400`: the request body is not valid JSON.
  - `404`: unknown address (`Route not found`).
  - `413`: the request body is too large.
  - `415`: the charset or the encoding of the request body is not supported.
  - `500`: internal server error.
- The description states the API's current behavior as fact, including behavior that `PRD.md` lists as unconfirmed.

**Staying in sync**

- When an endpoint changes, the description changes together with the code.
- `CLAUDE.md` lists `docs/openapi.yaml` and says to update it in the same change whenever an endpoint, its validation or its responses change.
- `npm test` fails when:
  - an endpoint exists in the code but not in the description, or the reverse;
  - an API response in any test differs from the description: an undescribed status code, an extra field or a missing field;
  - the description is not valid OpenAPI.
- A status code that no test triggers is not detected.
- Explanations and example values are reviewed by hand.

## Edge cases

- Requests from the page change real data. `DELETE /media/{id}` deletes the item permanently, with no extra confirmation.
- Without a login, the page still opens, and requests to `/media` return `401`.
- Production must use HTTPS. Over plain HTTP the browser does not keep the production session cookie, so a login on the page succeeds but the next requests to `/media` return `401`. Local use over HTTP works.
- The demo login is visible to everyone in production. Keep demo data out of production, or anyone can log in as the demo user.
- The description covers these current rules explicitly:
  - A completed item can have no rating.
  - When an item stops being completed, its rating and completion date are erased.
  - Unknown query parameters, such as `?color=red`, are ignored.

## Out of scope

- Sorting by rating and filtering by type. Each is a separate task that adds its own part of the description.
- Changes to the behavior of `/auth` and `/media` endpoints.
- CORS, login rate limits and password recovery.
- API versions and multiple versions of the description.
- A JSON version of the description.
- Custom page design. The page keeps the standard Swagger UI look.
- Client generation and a ready-made Postman collection.

## Open questions

None for this feature. The open questions in `PRD.md` remain open. If an answer changes the API, the description changes with it.
