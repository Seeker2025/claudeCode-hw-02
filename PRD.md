# Mediateka: product requirements

## Product

Mediateka is a REST API for keeping a personal list of books, movies, series and games.

Each user is one person who keeps their own list. Users cannot see each other's items. There are no roles and no shared lists.

## Features

- Register, log in, log out and get the current user.
- Add, view, edit and delete items in your own list.
- Browse the list page by page, filter it by type and status, and sort it by rating.

The product owner confirmed that there are no other features or rules. Treat anything outside this document as out of scope until the owner asks for it.

## Business rules

### Confirmed by the product owner

- An item is a book, a movie, a series or a game.
- A user can access only their own items.
- A rating is a whole number from 1 to 5.
- Only completed items have a rating.
- The list can be filtered by one type. Together with the status filter, it shows only the items that match both.
- The list can be sorted by rating, highest first by default or lowest first. Items without a rating come last in both directions, and items with the same rating are ordered newest first.

### Current behavior, taken from the code

The owner has not confirmed these individually.

**Status and completion**

- An item is planned, in progress or completed. A new item is planned unless the request says otherwise.
- When an item becomes completed, its completion date is set to the current time. Users cannot set the date themselves.
- While an item stays completed, edits keep its completion date, and keep its rating unless a new one is sent.
- When an item stops being completed, its rating and completion date are erased.
- A completed item can have no rating. A rating can be changed but not removed on its own.

**Items and list**

- A title has 1 to 100 characters, not counting spaces at the start and end.
- The same title can be added more than once.
- Deletion is permanent.
- The list shows the newest items first unless sorting is requested, 20 per page by default and 100 at most.

**Accounts**

- An email belongs to one account, regardless of letter case.
- A password has at least 8 characters.
- Registration also logs the user in. A session lasts 7 days and is not extended by activity.

## Open questions

The owner has not answered these. Ask before starting work that depends on one; until then, keep the current behavior.

1. Should a completed item be allowed to have no rating, and should users be able to remove a rating?
2. Should an item lose its rating and completion date for good when it stops being completed?
3. Should users be able to set the completion date, for example for a book they finished last year?
4. Are duplicate items acceptable?
5. Should unknown query parameters be ignored, as now, or rejected?
6. Which time zone applies if dates are ever grouped by day or month? The API returns UTC.
7. Will the service be public, and which clients will use it? This affects CORS, login rate limits and password recovery.
