/* @jest-environment node*/
// src/__tests__/messageProfiles.test.js

import { jest } from "@jest/globals";

const queryIn = jest.fn();

const select = jest.fn(() => ({
  in: queryIn,
}));

const from = jest.fn(() => ({
  select,
}));

jest.doMock("@/lib/supabase/client", () => ({
  createClient: () => ({ from }),
}));

const {
  getMessageProfiles,
  clearMessageProfileCache,
} = require("@/lib/messageProfiles");

function profile(id) {
  return {
    id,
    username: `user_${id}`,
    display_name: `User ${id}`,
  };
}

function deferred() {
  let resolve;
  let reject;

  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

async function flushMicrotasks() {
  for (let index = 0; index < 10; index++) {
    await Promise.resolve();
  }
}

beforeEach(() => {
  clearMessageProfileCache();
  jest.clearAllMocks();
  queryIn.mockReset();

  queryIn.mockImplementation(async (_, ids) => ({
    data: ids.map(profile),
    error: null,
  }));
});

afterEach(() => {
  jest.restoreAllMocks();
  clearMessageProfileCache();
});

describe("messageProfiles", () => {
  test("returns an empty object for an empty request", async () => {
    expect(await getMessageProfiles([])).toEqual({});
    expect(from).not.toHaveBeenCalled();
  });

  test("ignores empty IDs", async () => {
    const result = await getMessageProfiles([
      null,
      undefined,
      "",
      "1",
    ]);

    expect(result).toEqual({
      1: profile("1"),
    });

    expect(queryIn).toHaveBeenCalledWith(
      "id",
      ["1"]
    );
  });

  test("selects only required profile columns", async () => {
    await getMessageProfiles(["1"]);

    expect(from).toHaveBeenCalledWith("profiles");

    expect(select).toHaveBeenCalledWith(
      "id, username, display_name"
    );
  });

  test("returns profiles indexed by user ID", async () => {
    const result = await getMessageProfiles([
      "1",
      "2",
    ]);

    expect(result).toEqual({
      1: profile("1"),
      2: profile("2"),
    });
  });

  test("deduplicates repeated IDs", async () => {
    await getMessageProfiles([
      "1",
      "1",
      "2",
      "2",
    ]);

    expect(queryIn).toHaveBeenCalledTimes(1);

    expect(queryIn).toHaveBeenCalledWith(
      "id",
      ["1", "2"]
    );
  });

  test("reuses cached profiles", async () => {
    const first = await getMessageProfiles(["1"]);
    const second = await getMessageProfiles(["1"]);

    expect(first["1"]).toBe(second["1"]);
    expect(queryIn).toHaveBeenCalledTimes(1);
  });

  test("fetches only uncached profiles", async () => {
    await getMessageProfiles(["1", "2"]);

    await getMessageProfiles(["1", "2", "3"]);

    expect(queryIn).toHaveBeenCalledTimes(2);

    expect(queryIn).toHaveBeenLastCalledWith(
      "id",
      ["3"]
    );
  });

  test("combines simultaneous requests", async () => {
    const [first, second] = await Promise.all([
      getMessageProfiles(["1", "2"]),
      getMessageProfiles(["2", "3"]),
    ]);

    expect(queryIn).toHaveBeenCalledTimes(1);

    expect(queryIn).toHaveBeenCalledWith(
      "id",
      ["1", "2", "3"]
    );

    expect(first["2"]).toBe(second["2"]);
  });

  test("reuses a profile request already in progress", async () => {
    const request = deferred();

    queryIn.mockReturnValueOnce(request.promise);

    const first = getMessageProfiles(["1"]);

    await flushMicrotasks();

    const second = getMessageProfiles(["1"]);

    request.resolve({
      data: [profile("1")],
      error: null,
    });

    const results = await Promise.all([
      first,
      second,
    ]);

    expect(results[0]["1"]).toBe(results[1]["1"]);
    expect(queryIn).toHaveBeenCalledTimes(1);
  });

  test("processes no more than 100 IDs per batch", async () => {
    const ids = Array.from(
      { length: 205 },
      (_, index) => String(index)
    );

    const result = await getMessageProfiles(ids);

    expect(Object.keys(result)).toHaveLength(205);

    expect(queryIn).toHaveBeenCalledTimes(3);

    expect(
      queryIn.mock.calls.map(([, batch]) => batch.length)
    ).toEqual([100, 100, 5]);
  });

  test("does not start overlapping batch processors", async () => {
    const request = deferred();

    queryIn.mockReturnValueOnce(request.promise);

    const first = getMessageProfiles(["1"]);

    await flushMicrotasks();

    expect(queryIn).toHaveBeenCalledTimes(1);

    const second = getMessageProfiles(["2"]);
    const third = getMessageProfiles(["3"]);

    await flushMicrotasks();

    expect(queryIn).toHaveBeenCalledTimes(1);

    request.resolve({
      data: [profile("1")],
      error: null,
    });

    await Promise.all([first, second, third]);

    expect(queryIn).toHaveBeenCalledTimes(2);

    expect(queryIn).toHaveBeenLastCalledWith(
      "id",
      ["2", "3"]
    );
  });

  test("caches missing profiles", async () => {
    queryIn.mockResolvedValueOnce({
      data: [],
      error: null,
    });

    const first = await getMessageProfiles(["missing"]);
    const second = await getMessageProfiles(["missing"]);

    expect(first).toEqual({ missing: null });
    expect(second).toEqual({ missing: null });

    expect(queryIn).toHaveBeenCalledTimes(1);
  });

  test("expires existing profiles after five minutes", async () => {
    const now = 1000000;

    const clock = jest
      .spyOn(Date, "now")
      .mockReturnValue(now);

    await getMessageProfiles(["1"]);

    clock.mockReturnValue(now + 299999);

    await getMessageProfiles(["1"]);

    expect(queryIn).toHaveBeenCalledTimes(1);

    clock.mockReturnValue(now + 300000);

    await getMessageProfiles(["1"]);

    expect(queryIn).toHaveBeenCalledTimes(2);
  });

  test("expires missing profiles after thirty seconds", async () => {
    const now = 1000000;

    const clock = jest
      .spyOn(Date, "now")
      .mockReturnValue(now);

    queryIn.mockResolvedValueOnce({
      data: [],
      error: null,
    });

    await getMessageProfiles(["1"]);

    clock.mockReturnValue(now + 29999);

    await getMessageProfiles(["1"]);

    expect(queryIn).toHaveBeenCalledTimes(1);

    clock.mockReturnValue(now + 30000);

    const result = await getMessageProfiles(["1"]);

    expect(queryIn).toHaveBeenCalledTimes(2);
    expect(result["1"]).toEqual(profile("1"));
  });

  test("evicts old profiles when the cache exceeds 1000 entries", async () => {
    const ids = Array.from(
      { length: 1001 },
      (_, index) => String(index)
    );

    await getMessageProfiles(ids);

    queryIn.mockClear();

    await getMessageProfiles(["1000"]);

    expect(queryIn).not.toHaveBeenCalled();

    await getMessageProfiles(["0"]);

    expect(queryIn).toHaveBeenCalledTimes(1);
  });

  test("propagates Supabase errors", async () => {
    const error = new Error("Database unavailable");

    queryIn.mockResolvedValueOnce({
      data: null,
      error,
    });

    await expect(
      getMessageProfiles(["1"])
    ).rejects.toThrow("Database unavailable");
  });

  test("allows failed requests to be retried", async () => {
    queryIn.mockRejectedValueOnce(
      new Error("Network error")
    );

    await expect(
      getMessageProfiles(["1"])
    ).rejects.toThrow("Network error");

    const result = await getMessageProfiles(["1"]);

    expect(result["1"]).toEqual(profile("1"));
    expect(queryIn).toHaveBeenCalledTimes(2);
  });

  test("clears cached profiles", async () => {
    await getMessageProfiles(["1"]);

    clearMessageProfileCache();

    await getMessageProfiles(["1"]);

    expect(queryIn).toHaveBeenCalledTimes(2);
  });

  test("clears queued requests before they start", async () => {
    const request = getMessageProfiles(["1"]);

    clearMessageProfileCache();

    expect(await request).toEqual({});

    await flushMicrotasks();

    expect(queryIn).not.toHaveBeenCalled();
  });

  test("ignores stale responses after logout", async () => {
    const request = deferred();

    queryIn.mockReturnValueOnce(request.promise);

    const pending = getMessageProfiles(["1"]);

    await flushMicrotasks();

    clearMessageProfileCache();

    request.resolve({
      data: [profile("1")],
      error: null,
    });

    expect(await pending).toEqual({});

    await getMessageProfiles(["1"]);

    expect(queryIn).toHaveBeenCalledTimes(2);
  });

  test("old requests cannot overwrite newer cached profiles", async () => {
    const request = deferred();

    queryIn.mockReturnValueOnce(request.promise);

    const oldPending = getMessageProfiles(["1"]);

    await flushMicrotasks();

    clearMessageProfileCache();

    const updated = {
      ...profile("1"),
      display_name: "Updated name",
    };

    queryIn.mockResolvedValueOnce({
      data: [updated],
      error: null,
    });

    await getMessageProfiles(["1"]);

    request.resolve({
      data: [profile("1")],
      error: null,
    });

    await oldPending;

    const result = await getMessageProfiles(["1"]);

    expect(result["1"]).toEqual(updated);
    expect(queryIn).toHaveBeenCalledTimes(2);
  });
});