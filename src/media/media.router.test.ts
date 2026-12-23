import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { app } from "../app.ts";
import { prisma } from "../db/prisma.ts";

// An agent keeps the session cookie between requests, like a browser.
let agent = request.agent(app);

beforeEach(async () => {
  // Sessions and media items are deleted together with their user.
  await prisma.user.deleteMany();

  agent = request.agent(app);
  await agent
    .post("/auth/register")
    .send({ email: "user@example.com", password: "password123" });
});

describe("POST /media", () => {
  it("creates an item with the planned status by default", async () => {
    const res = await agent
      .post("/media")
      .send({ title: "Dune", type: "book" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: "Dune",
      type: "book",
      status: "planned",
      rating: null,
      completedAt: null,
    });
  });

  it("sets the completion date when creating a completed item", async () => {
    await agent
      .post("/media")
      .send({ title: "Dune", type: "book", status: "completed", rating: 5 });

    const item = await prisma.mediaItem.findFirstOrThrow();
    expect(item.completedAt).toBeInstanceOf(Date);
  });

  it("rejects an item without a title", async () => {
    const res = await agent.post("/media").send({ type: "book" });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.title");
  });
});

describe("GET /media/:id", () => {
  it("returns an item by id", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.get(`/media/${item.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: item.id, title: "Dune" });
  });

  it("returns 404 for an item that does not exist", async () => {
    const res = await agent.get("/media/999999");

    expect(res.status).toBe(404);
  });
});

describe("PATCH /media/:id", () => {
  it("updates the title of an item", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent
      .patch(`/media/${item.id}`)
      .send({ title: "Dune Messiah" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: "Dune Messiah", type: "book" });
  });

  it("rejects an empty update", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.patch(`/media/${item.id}`).send({});

    expect(res.status).toBe(400);
  });
});

describe("DELETE /media/:id", () => {
  it("deletes an item", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.delete(`/media/${item.id}`);

    expect(res.status).toBe(204);
    expect(await prisma.mediaItem.count()).toBe(0);
  });
});

describe("GET /media", () => {
  it("returns 401 without a session", async () => {
    const res = await request(app).get("/media");

    expect(res.status).toBe(401);
  });

  it("lists the newest items first by default", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    await agent.post("/media").send({ title: "Third", type: "book" });

    const res = await agent.get("/media");

    expect(res.body).toMatchObject({
      items: [{ title: "Third" }, { title: "Second" }, { title: "First" }],
    });
  });

  it("filters items by status", async () => {
    await agent
      .post("/media")
      .send({ title: "Dune", type: "book", status: "completed" });
    await agent
      .post("/media")
      .send({ title: "Hades", type: "game", status: "planned" });

    const res = await agent.get("/media?status=completed");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });

  it("returns the requested page with the totals", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    await agent.post("/media").send({ title: "Third", type: "book" });

    const res = await agent.get("/media?page=2&perPage=2");

    expect(res.body).toMatchObject({
      items: [{ title: "First" }],
      page: 2,
      perPage: 2,
      totalItems: 3,
      totalPages: 2,
    });
  });

  it("rejects an invalid page number", async () => {
    const res = await agent.get("/media?page=0");

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.page");
  });
});

describe("GET /media sorted by rating", () => {
  // Listed in the order they are added.
  const items = [
    { title: "Three", status: "completed", rating: 3 },
    { title: "Older five", status: "completed", rating: 5 },
    { title: "Planned", status: "planned" },
    { title: "One", status: "completed", rating: 1 },
    { title: "Completed without a rating", status: "completed" },
    { title: "Newer five", status: "completed", rating: 5 },
    { title: "In progress", status: "in_progress" },
  ];
  const highestFirst = [
    "Newer five",
    "Older five",
    "Three",
    "One",
    "In progress",
    "Completed without a rating",
    "Planned",
  ];
  const lowestFirst = [
    "One",
    "Three",
    "Newer five",
    "Older five",
    "In progress",
    "Completed without a rating",
    "Planned",
  ];

  async function listTitles(query: string): Promise<string[]> {
    const res = await agent.get(`/media${query}`);
    expect(res.status).toBe(200);
    const body = res.body as { items: { title: string }[] };
    return body.items.map(({ title }) => title);
  }

  beforeEach(async () => {
    for (const item of items) {
      await agent.post("/media").send({ type: "book", ...item });
    }
  });

  it.each([
    ["?sort=rating&order=desc", highestFirst],
    ["?sort=rating&order=asc", lowestFirst],
    ["?sort=rating", highestFirst],
  ])("orders the whole list for %s", async (query, expected) => {
    expect(await listTitles(query)).toEqual(expected);
  });

  it("keeps the newest items first without sorting", async () => {
    expect(await listTitles("")).toEqual(
      items.map(({ title }) => title).reverse(),
    );
  });

  it("sorts only the items with the requested status", async () => {
    expect(await listTitles("?status=completed&sort=rating&order=asc")).toEqual(
      [
        "One",
        "Three",
        "Newer five",
        "Older five",
        "Completed without a rating",
      ],
    );
  });

  it.each(["planned", "in_progress"])(
    "keeps the newest items first for the %s status",
    async (status) => {
      await agent
        .post("/media")
        .send({ title: "Added last", type: "book", status });
      const unsorted = await listTitles(`?status=${status}`);

      expect(unsorted).toHaveLength(2);
      for (const order of ["asc", "desc"]) {
        expect(
          await listTitles(`?status=${status}&sort=rating&order=${order}`),
        ).toEqual(unsorted);
      }
    },
  );

  it.each([
    ["desc", highestFirst],
    ["asc", lowestFirst],
  ])(
    "shows every item once across the pages for %s",
    async (order, expected) => {
      const titles: string[] = [];
      for (const page of [1, 2, 3, 4]) {
        const query = `?sort=rating&order=${order}&perPage=2&page=${page}`;
        titles.push(...(await listTitles(query)));
      }

      expect(titles).toEqual(expected);
    },
  );

  it("keeps the total number of items", async () => {
    const res = await agent.get("/media?sort=rating&perPage=2");

    expect(res.body).toMatchObject({ totalItems: 7, totalPages: 4 });
  });

  it.each([
    ["?sort=title", "sort"],
    ["?sort=", "sort"],
    ["?sort=rating&order=up", "order"],
    ["?sort=rating&order=", "order"],
  ])("rejects %s and names the wrong parameter", async (query, parameter) => {
    const res = await agent.get(`/media${query}`);

    expect(res.status).toBe(400);
    const body = res.body as { errors: object };
    expect(Object.keys(body.errors)).toEqual([parameter]);
  });

  it("rejects order without sort", async () => {
    const res = await agent.get("/media?order=asc");

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      errors: { order: ["order works only together with sort"] },
    });
  });

  it.each([
    ["?order=asc&status=unknown", "status"],
    ["?order=asc&page=abc", "page"],
  ])(
    "reports order without sort and the other error for %s",
    async (query, parameter) => {
      const res = await agent.get(`/media${query}`);

      expect(res.status).toBe(400);
      const body = res.body as { errors: Record<string, string[]> };
      expect(Object.keys(body.errors).sort()).toEqual(
        ["order", parameter].sort(),
      );
      expect(body.errors["order"]).toEqual([
        "order works only together with sort",
      ]);
    },
  );

  it("reports only sort when its value is wrong and order is valid", async () => {
    const res = await agent.get("/media?sort=title&order=asc");

    expect(res.status).toBe(400);
    const body = res.body as { errors: object };
    expect(Object.keys(body.errors)).toEqual(["sort"]);
  });
});

describe("GET /media filtered by type", () => {
  // Listed in the order they are added.
  const items = [
    { title: "Book 3", type: "book", status: "completed", rating: 3 },
    { title: "Movie", type: "movie", status: "completed", rating: 4 },
    { title: "Book 5", type: "book", status: "completed", rating: 5 },
    { title: "Series", type: "series", status: "in_progress" },
    { title: "Planned book", type: "book", status: "planned" },
    { title: "Game", type: "game", status: "planned" },
  ];

  async function getPage(query: string) {
    const res = await agent.get(`/media${query}`);
    expect(res.status).toBe(200);
    const body = res.body as {
      items: { title: string }[];
      totalItems: number;
      totalPages: number;
    };
    return {
      titles: body.items.map(({ title }) => title),
      totalItems: body.totalItems,
      totalPages: body.totalPages,
    };
  }

  beforeEach(async () => {
    for (const item of items) {
      await agent.post("/media").send(item);
    }
  });

  it.each([
    ["book", ["Planned book", "Book 5", "Book 3"]],
    ["movie", ["Movie"]],
    ["series", ["Series"]],
    ["game", ["Game"]],
  ])("returns only the items of the %s type", async (type, titles) => {
    expect(await getPage(`?type=${type}`)).toEqual({
      titles,
      totalItems: titles.length,
      totalPages: 1,
    });
  });

  it.each(["", "?color=red"])(
    "returns the whole list without a type for '%s'",
    async (query) => {
      const { titles } = await getPage(query);

      expect(titles).toEqual(items.map(({ title }) => title).reverse());
    },
  );

  it("returns only the items that match both the type and the status", async () => {
    const { titles, totalItems } = await getPage("?type=book&status=completed");

    expect(titles).toEqual(["Book 5", "Book 3"]);
    expect(totalItems).toBe(2);
  });

  it.each([
    ["desc", ["Book 5", "Book 3", "Planned book"]],
    ["asc", ["Book 3", "Book 5", "Planned book"]],
  ])(
    "sorts the filtered list and divides it into pages for %s",
    async (order, expected) => {
      const query = `?type=book&sort=rating&order=${order}&perPage=2`;

      expect(await getPage(`${query}&page=1`)).toEqual({
        titles: expected.slice(0, 2),
        totalItems: 3,
        totalPages: 2,
      });
      expect(await getPage(`${query}&page=2`)).toEqual({
        titles: expected.slice(2),
        totalItems: 3,
        totalPages: 2,
      });
    },
  );

  it("returns an empty list when no item matches", async () => {
    expect(await getPage("?type=movie&status=planned")).toEqual({
      titles: [],
      totalItems: 0,
      totalPages: 0,
    });
  });

  it.each([
    ["?type=podcast", ["type"]],
    ["?type=", ["type"]],
    ["?type=Book", ["type"]],
    ["?type=book&type=movie", ["type"]],
    [
      "?type=podcast&status=unknown&page=0&order=asc",
      ["order", "page", "status", "type"],
    ],
  ])("rejects %s and names every wrong parameter", async (query, expected) => {
    const res = await agent.get(`/media${query}`);

    expect(res.status).toBe(400);
    const body = res.body as { errors: object };
    expect(Object.keys(body.errors).sort()).toEqual(expected);
  });
});

describe("another user's items", () => {
  beforeEach(async () => {
    const otherAgent = request.agent(app);
    await otherAgent
      .post("/auth/register")
      .send({ email: "other@example.com", password: "password123" });
    await otherAgent.post("/media").send({ title: "Hades", type: "game" });
  });

  it("returns 404 when reading another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.get(`/media/${item.id}`);

    expect(res.status).toBe(404);
  });

  it("returns 404 and changes nothing when updating another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.patch(`/media/${item.id}`).send({ title: "Mine" });

    expect(res.status).toBe(404);
    expect(await prisma.mediaItem.findFirstOrThrow()).toEqual(item);
  });

  it("returns 404 and keeps the item when deleting another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.delete(`/media/${item.id}`);

    expect(res.status).toBe(404);
    expect(await prisma.mediaItem.count()).toBe(1);
  });

  it("lists only the user's own items", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });

    const res = await agent.get("/media");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });
});
