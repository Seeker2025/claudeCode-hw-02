# Filter the list by type

## Goal

A user can see only the books, movies, series or games in their own list.

## Behavior

The feature is done when every statement below is true.

**Filter**

- `type` in the query of `GET /media` returns only the items of that type. The allowed values are `book`, `movie`, `series` and `game`.
- A request can ask for one type.
- Without `type`, the list stays as it is now.

**With the status filter, sorting and pages**

- With both `type` and `status`, the list has only the items that match both.
- Sorting by rating and pages apply to the filtered list. The order rules in `specs/sort-by-rating.md` stay the same.
- The total number of items and pages counts only the filtered items.

**Errors**

- An unsupported `type` value returns `400`, and the error names `type`.
- The error is reported together with errors in other parameters, such as `status` or `page`.

**Documents and tests**

- `docs/openapi.yaml` describes the filter. It is updated in the same change as the code, as `CLAUDE.md` requires.
- `PRD.md` mentions the filter.
- `CLAUDE.md`, `docs/openapi.yaml` and `specs/api-docs.md` no longer use `?type=book` as the example of an unknown parameter. They use a parameter that the API does not have.
- Tests cover every statement in **Filter**, **With the status filter, sorting and pages** and **Errors**, and every edge case.

## Edge cases

- These values are unsupported and return `400`: an unknown type (`?type=podcast`), an empty value (`?type=`), a different letter case (`?type=Book`) and more than one type (`?type=book&type=movie`).
- When no item matches, the response is successful: the list is empty and the total is 0.

## Out of scope

- Choosing several types or statuses at once.
- Excluding a type, such as everything except games.
- Filters by other fields: title, rating or dates.
- Sorting by type and counting the items of each type.
- New types.
- Remembering the chosen filter: each request states it.
- Changes to how unknown query parameters are handled. They are still ignored.

## Open questions

None for this feature. Question 5 (unknown query parameters) in `PRD.md` is related and remains open. This feature keeps the current behavior.
