// src/__tests__/contacts.test.js

import {
  describe,
  test,
  expect,
  jest,
  beforeEach,
} from "@jest/globals";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const CONTACT_ID = "22222222-2222-4222-8222-222222222222";

let service;
let supabase;
let builder;

beforeEach(() => {
  jest.resetModules();

  builder = {
    select: jest.fn().mockReturnThis(),
    or: jest.fn().mockReturnThis(),
    neq: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    abortSignal: jest.fn().mockReturnThis(),

    then: jest.fn((resolve, reject) =>
      Promise.resolve({
        data: [],
        error: null,
      }).then(resolve, reject)
    ),
  };

  supabase = {
    auth: {
      getUser: jest.fn().mockResolvedValue({
        data: {
          user: { id: USER_ID },
        },
        error: null,
      }),
    },
    from: jest.fn().mockReturnValue(builder),
  };

  jest.doMock("@/lib/supabase/client", () => ({
    createClient: () => supabase,
  }));

  service = require("@/lib/contacts");
});

function mockResponse(data, error = null) {
  builder.then.mockImplementation((resolve, reject) =>
    Promise.resolve({ data, error }).then(resolve, reject)
  );
}

describe("search normalization", () => {
  test.each([
    [" john ", "john"],
    ["jo%hn", "john"],
    ["jo_hn", "john"],
    ["(john)", "john"],
    ['"john"', "john"],
    [null, ""],
    [undefined, ""],
    [123, ""],
  ])("normalizes %p to %p", (input, expected) => {
    expect(service.normalizeSearch(input)).toBe(expected);
  });

  test("limits search length to 100 characters", () => {
    expect(
      service.normalizeSearch("a".repeat(200))
    ).toHaveLength(100);
  });
});

describe("searchUsers", () => {
  test.each(["", "a", " ", "%", null])(
    "does not query for invalid search %p",
    async (query) => {
      expect(await service.searchUsers(query)).toEqual([]);

      expect(supabase.from).not.toHaveBeenCalled();
      expect(supabase.auth.getUser).not.toHaveBeenCalled();
    }
  );

  test("searches profiles", async () => {
    const users = [{ id: CONTACT_ID, username: "john" }];

    mockResponse(users);

    expect(await service.searchUsers("john")).toEqual(users);

    expect(supabase.from).toHaveBeenCalledWith("profiles");

    expect(builder.select).toHaveBeenCalledWith(
      "id, username, display_name, avatar_url"
    );

    expect(builder.or).toHaveBeenCalledWith(
      "username.ilike.%john%,display_name.ilike.%john%"
    );
  });

  test("excludes the authenticated user", async () => {
    await service.searchUsers("john");

    expect(builder.neq).toHaveBeenCalledWith("id", USER_ID);
  });

  test("limits results to 20 users", async () => {
    await service.searchUsers("john");

    expect(builder.limit).toHaveBeenCalledWith(20);
  });

  test("uses deterministic result ordering", async () => {
    await service.searchUsers("john");

    expect(builder.order).toHaveBeenNthCalledWith(
      1,
      "username",
      { ascending: true }
    );

    expect(builder.order).toHaveBeenNthCalledWith(
      2,
      "id",
      { ascending: true }
    );
  });

  test("returns an empty array for null data", async () => {
    mockResponse(null);

    expect(await service.searchUsers("john")).toEqual([]);
  });

  test("propagates database errors", async () => {
    mockResponse(null, new Error("Search failed"));

    await expect(
      service.searchUsers("john")
    ).rejects.toThrow("Search failed");
  });

  test("passes an abort signal to Supabase", async () => {
    const controller = new AbortController();

    await service.searchUsers("john", {
      signal: controller.signal,
    });

    expect(builder.abortSignal).toHaveBeenCalledWith(
      controller.signal
    );
  });

  test("does not authenticate an already aborted search", async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      service.searchUsers("john", {
        signal: controller.signal,
      })
    ).rejects.toMatchObject({
      name: "AbortError",
    });

    expect(supabase.auth.getUser).not.toHaveBeenCalled();
    expect(supabase.from).not.toHaveBeenCalled();
  });

  test("does not query when aborted during authentication", async () => {
    const controller = new AbortController();

    supabase.auth.getUser.mockImplementation(async () => {
      controller.abort();

      return {
        data: { user: { id: USER_ID } },
        error: null,
      };
    });

    await expect(
      service.searchUsers("john", {
        signal: controller.signal,
      })
    ).rejects.toMatchObject({
      name: "AbortError",
    });

    expect(supabase.from).not.toHaveBeenCalled();
  });

  test("rejects unauthenticated searches", async () => {
    supabase.auth.getUser.mockResolvedValue({
      data: { user: null },
      error: null,
    });

    await expect(
      service.searchUsers("john")
    ).rejects.toThrow("Not authenticated");

    expect(supabase.from).not.toHaveBeenCalled();
  });
});

describe("getContacts", () => {
  test("flattens contact relationships", async () => {
    mockResponse([
      {
        id: "relation-1",
        profiles: {
          id: CONTACT_ID,
          username: "john",
          display_name: "John",
          avatar_url: null,
        },
      },
    ]);

    expect(await service.getContacts()).toEqual([
      {
        id: CONTACT_ID,
        username: "john",
        display_name: "John",
        avatar_url: null,
        relationId: "relation-1",
      },
    ]);
  });

  test("ignores missing profiles", async () => {
    mockResponse([
      { id: "relation-1", profiles: null },
    ]);

    expect(await service.getContacts()).toEqual([]);
  });

  test("filters contacts by authenticated user", async () => {
    await service.getContacts();

    expect(supabase.from).toHaveBeenCalledWith("contacts");
    expect(builder.eq).toHaveBeenCalledWith("user_id", USER_ID);
  });

  test("orders newest contacts first", async () => {
    await service.getContacts();

    expect(builder.order).toHaveBeenCalledWith(
      "created_at",
      { ascending: false }
    );
  });

  test("handles null data", async () => {
    mockResponse(null);

    expect(await service.getContacts()).toEqual([]);
  });

  test("propagates database errors", async () => {
    mockResponse(null, new Error("Fetch failed"));

    await expect(
      service.getContacts()
    ).rejects.toThrow("Fetch failed");
  });
});

describe("addContact", () => {
  test("adds a contact for the authenticated user", async () => {
    await service.addContact(CONTACT_ID);

    expect(supabase.from).toHaveBeenCalledWith("contacts");

    expect(builder.insert).toHaveBeenCalledWith({
      user_id: USER_ID,
      contact_id: CONTACT_ID,
    });
  });

  test.each([null, "", "invalid"])(
    "rejects invalid contact ID %p",
    async (id) => {
      await expect(
        service.addContact(id)
      ).rejects.toThrow("Invalid contact ID.");

      expect(supabase.auth.getUser).not.toHaveBeenCalled();
      expect(supabase.from).not.toHaveBeenCalled();
    }
  );

  test("prevents adding yourself", async () => {
    await expect(
      service.addContact(USER_ID)
    ).rejects.toThrow("You cannot add yourself");

    expect(builder.insert).not.toHaveBeenCalled();
  });

  test("propagates insert errors", async () => {
    mockResponse(null, new Error("Insert failed"));

    await expect(
      service.addContact(CONTACT_ID)
    ).rejects.toThrow("Insert failed");
  });
});

describe("removeContact", () => {
  test("removes only the specified contact", async () => {
    await service.removeContact(CONTACT_ID);

    expect(supabase.from).toHaveBeenCalledWith("contacts");
    expect(builder.delete).toHaveBeenCalled();

    expect(builder.eq).toHaveBeenCalledWith(
      "user_id",
      USER_ID
    );

    expect(builder.eq).toHaveBeenCalledWith(
      "contact_id",
      CONTACT_ID
    );
  });

  test("rejects invalid contact IDs", async () => {
    await expect(
      service.removeContact("invalid")
    ).rejects.toThrow("Invalid contact ID.");

    expect(supabase.from).not.toHaveBeenCalled();
  });

  test("propagates delete errors", async () => {
    mockResponse(null, new Error("Delete failed"));

    await expect(
      service.removeContact(CONTACT_ID)
    ).rejects.toThrow("Delete failed");
  });
});