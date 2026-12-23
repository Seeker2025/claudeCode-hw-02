# Sort the list by rating

## Goal

A user can order their own list by rating, to see what they liked most or least.

## Behavior

The feature is done when every statement below is true.

**Order**

- `sort=rating` in the query of `GET /media` sorts the list by rating. `order=desc` puts the highest ratings first, `order=asc` the lowest.
- `sort=rating` without `order` puts the highest ratings first.
- Items without a rating come after all rated items, in both directions.
- Items with the same rating are ordered newest added first, in both directions. Items without a rating follow the same order among themselves.
- Without sorting, the list keeps its current order: newest added first.

**With the status filter and pages**

- Sorting works together with the status filter and with pages.
- The order applies to the whole filtered list, which is then divided into pages. Going through all pages shows every item exactly once, as long as the list does not change.
- Sorting changes only the order: the items in the list and their total number stay the same.

**Errors**

- An unsupported `sort` or `order` value returns `400`, and the error names the wrong parameter. An empty value, such as `?sort=`, is unsupported too.
- `order` without `sort` returns `400`, and the error says that `order` works only together with `sort`. The error is reported together with errors in other parameters, such as `status` or `page`. It is not reported when `sort` is sent with a wrong value: the error for `sort` is enough.

**Description and tests**

- `docs/openapi.yaml` describes sorting, its default direction, the place of items without a rating and the `400` errors. It is updated in the same change as the code, as `CLAUDE.md` requires.
- Tests cover every statement in **Order**, **With the status filter and pages** and **Errors**.

## Edge cases

- A completed item without a rating is placed with the other items without a rating, after all rated items.
- With the status filter set to planned or in progress, no item has a rating, so the sorted list has the same order as the unsorted one.

## Out of scope

- Sorting by other fields, such as title, completion date or type.
- Sorting by several fields chosen by the user.
- Filtering by type, which is a separate task in `ROADMAP.md`, and filtering by rating.
- Remembering the chosen sorting: each request states it.
- Changes to the rating rules: which items can have a rating and whether it can be removed.
- Changes to how unknown query parameters are handled. They are still ignored.

## Open questions

None for this feature. Questions 1 (completed items without a rating) and 5 (unknown query parameters) in `PRD.md` are related and remain open. This feature keeps the current behavior for both.
