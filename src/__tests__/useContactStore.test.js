// src/__tests__/useContactStore.test.js

import {
    describe,
    test,
    expect,
    jest,
    beforeEach,
    afterEach,
} from "@jest/globals";

const CONTACT = {
    id: "contact-1",
    username: "john",
    display_name: "John",
};

const SECOND_CONTACT = {
    id: "contact-2",
    username: "jane",
    display_name: "Jane",
};

let store;
let api;

function deferred() {
    let resolve;
    let reject;

    const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
    });

    return { promise, resolve, reject };
}

beforeEach(() => {
    jest.resetModules();

    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-11-28T12:00:00Z"));

    api = {
        getContacts: jest.fn().mockResolvedValue([CONTACT]),
        addContact: jest.fn().mockResolvedValue(undefined),
        removeContact: jest.fn().mockResolvedValue(undefined),
    };

    jest.doMock("@/lib/contacts", () => api);

    store = require("@/store/useContactStore").default;
});

afterEach(() => {
    store.getState().reset();
    jest.useRealTimers();
});

describe("initial state", () => {
    test("starts with empty contacts", () => {
        expect(store.getState()).toMatchObject({
            contacts: [],
            loading: false,
            error: null,
            lastFetchedAt: 0,
        });
    });
});

describe("fetchContacts", () => {
    test("loads contacts", async () => {
        expect(await store.getState().fetchContacts()).toBe(true);

        expect(store.getState().contacts).toEqual([CONTACT]);
        expect(store.getState().loading).toBe(false);
        expect(api.getContacts).toHaveBeenCalledTimes(1);
    });

    test("sets loading while fetching", async () => {
        const request = deferred();

        api.getContacts.mockReturnValue(request.promise);

        const result = store.getState().fetchContacts();

        expect(store.getState().loading).toBe(true);

        request.resolve([CONTACT]);

        await result;

        expect(store.getState().loading).toBe(false);
    });

    test("reuses a fresh cached result", async () => {
        await store.getState().fetchContacts();
        await store.getState().fetchContacts();

        expect(api.getContacts).toHaveBeenCalledTimes(1);
    });

    test("retains cache for 59999 milliseconds", async () => {
        await store.getState().fetchContacts();

        jest.advanceTimersByTime(59_999);

        await store.getState().fetchContacts();

        expect(api.getContacts).toHaveBeenCalledTimes(1);
    });

    test("refreshes cache after 60000 milliseconds", async () => {
        await store.getState().fetchContacts();

        jest.advanceTimersByTime(60_000);

        await store.getState().fetchContacts();

        expect(api.getContacts).toHaveBeenCalledTimes(2);
    });

    test("supports forced refresh", async () => {
        await store.getState().fetchContacts();

        await store.getState().fetchContacts({ force: true });

        expect(api.getContacts).toHaveBeenCalledTimes(2);
    });

    test("coalesces simultaneous fetches", async () => {
        const request = deferred();

        api.getContacts.mockReturnValue(request.promise);

        const first = store.getState().fetchContacts();
        const second = store.getState().fetchContacts();

        expect(first).toBe(second);

        request.resolve([CONTACT]);

        await Promise.all([first, second]);

        expect(api.getContacts).toHaveBeenCalledTimes(1);
    });

    test("preserves unchanged contact references", async () => {
        await store.getState().fetchContacts();

        const previous = store.getState().contacts;

        api.getContacts.mockResolvedValue([{ ...CONTACT }]);

        await store.getState().fetchContacts({ force: true });

        expect(store.getState().contacts).toBe(previous);
        expect(store.getState().contacts[0]).toBe(previous[0]);
    });

    test("replaces changed contact objects", async () => {
        await store.getState().fetchContacts();

        const previous = store.getState().contacts[0];

        api.getContacts.mockResolvedValue([
            {
                ...CONTACT,
                display_name: "John Smith",
            },
        ]);

        await store.getState().fetchContacts({ force: true });

        expect(store.getState().contacts[0]).not.toBe(previous);
        expect(store.getState().contacts[0].display_name).toBe("John Smith");
    });

    test("preserves unaffected contacts", async () => {
        api.getContacts.mockResolvedValue([
            CONTACT,
            SECOND_CONTACT,
        ]);

        await store.getState().fetchContacts();

        const previous = store.getState().contacts;

        api.getContacts.mockResolvedValue([
            { ...CONTACT, display_name: "Updated" },
            { ...SECOND_CONTACT },
        ]);

        await store.getState().fetchContacts({ force: true });

        expect(store.getState().contacts[0]).not.toBe(previous[0]);
        expect(store.getState().contacts[1]).toBe(previous[1]);
    });

    test("handles fetch errors", async () => {
        api.getContacts.mockRejectedValue(new Error("Unable to fetch"));

        expect(await store.getState().fetchContacts()).toBe(false);

        expect(store.getState()).toMatchObject({
            loading: false,
            error: "Unable to fetch",
            lastFetchedAt: 0,
        });
    });

    test("recovers after a failed fetch", async () => {
        api.getContacts.mockRejectedValueOnce(new Error("Failed"));

        await store.getState().fetchContacts();

        expect(await store.getState().fetchContacts()).toBe(true);

        expect(store.getState().error).toBeNull();
    });

    test("refreshes when invalidated during an active fetch", async () => {
        const request = deferred();

        api.getContacts
            .mockReturnValueOnce(request.promise)
            .mockResolvedValueOnce([SECOND_CONTACT]);

        const result = store.getState().fetchContacts();

        // Allow the first request to start.
        await Promise.resolve();

        store.getState().invalidate();

        request.resolve([CONTACT]);

        expect(await result).toBe(true);

        expect(api.getContacts).toHaveBeenCalledTimes(2);

        expect(store.getState().contacts).toEqual([
            SECOND_CONTACT,
        ]);
    });
});

describe("contact mutations", () => {
    test("adds a contact and refreshes", async () => {
        expect(await store.getState().add(CONTACT.id)).toBe(true);
        expect(api.addContact).toHaveBeenCalledWith(CONTACT.id);
        expect(api.getContacts).toHaveBeenCalledTimes(1);
    });

    test("removes a contact and refreshes", async () => {
        await store.getState().fetchContacts();

        api.getContacts.mockResolvedValue([]);

        expect(await store.getState().remove(CONTACT.id)).toBe(true);

        expect(api.removeContact).toHaveBeenCalledWith(CONTACT.id);
        expect(store.getState().contacts).toEqual([]);
    });

    test("coalesces duplicate mutations", async () => {
        const request = deferred();

        api.addContact.mockReturnValue(request.promise);

        const first = store.getState().add(CONTACT.id);
        const second = store.getState().add(CONTACT.id);

        expect(first).toBe(second);

        request.resolve();

        await Promise.all([first, second]);

        expect(api.addContact).toHaveBeenCalledTimes(1);
    });

    test("rejects a different concurrent mutation", async () => {
        const request = deferred();

        api.addContact.mockReturnValue(request.promise);

        const first = store.getState().add(CONTACT.id);

        expect(await store.getState().remove(SECOND_CONTACT.id)).toBe(false);
        expect(api.removeContact).not.toHaveBeenCalled();

        request.resolve();

        await first;
    });

    test("rejects missing contact IDs", async () => {
        expect(await store.getState().add(null)).toBe(false);

        expect(api.addContact).not.toHaveBeenCalled();

        expect(store.getState().error).toBe("Invalid contact.");
    });

    test("handles mutation errors", async () => {
        api.addContact.mockRejectedValue(new Error("Add failed"));

        expect(await store.getState().add(CONTACT.id)).toBe(false);

        expect(store.getState().error).toBe("Add failed");
        expect(api.getContacts).not.toHaveBeenCalled();
    });

    test("handles refresh failure after mutation", async () => {
        api.getContacts.mockRejectedValue(new Error("Refresh failed"));

        expect(await store.getState().add(CONTACT.id)).toBe(false);

        expect(api.addContact).toHaveBeenCalledTimes(1);
        expect(store.getState().error).toBe("Refresh failed");
    });

    test("allows another mutation after failure", async () => {
        api.addContact.mockRejectedValueOnce(new Error("Failed"));

        await store.getState().add(CONTACT.id);

        expect(await store.getState().add(CONTACT.id)).toBe(true);
    });
});

describe("invalidation and reset", () => {
    test("invalidates the cache", async () => {
        await store.getState().fetchContacts();

        store.getState().invalidate();

        expect(store.getState().lastFetchedAt).toBe(0);

        await store.getState().fetchContacts();

        expect(api.getContacts).toHaveBeenCalledTimes(2);
    });

    test("resets the store", async () => {
        await store.getState().fetchContacts();

        store.getState().reset();

        expect(store.getState()).toMatchObject({
            contacts: [],
            loading: false,
            error: null,
            lastFetchedAt: 0,
        });
    });

    test("ignores fetch results after reset", async () => {
        const request = deferred();

        api.getContacts.mockReturnValue(request.promise);

        const result = store.getState().fetchContacts();

        await Promise.resolve();

        store.getState().reset();

        request.resolve([CONTACT]);

        expect(await result).toBe(false);
        expect(store.getState().contacts).toEqual([]);
    });

    test("ignores mutation results after reset", async () => {
        const request = deferred();

        api.addContact.mockReturnValue(request.promise);

        const result = store.getState().add(CONTACT.id);

        await Promise.resolve();

        store.getState().reset();

        request.resolve();

        expect(await result).toBe(false);
        expect(api.getContacts).not.toHaveBeenCalled();
        expect(store.getState().contacts).toEqual([]);
    });

    test("allows a new fetch after reset", async () => {
        const request = deferred();

        api.getContacts
            .mockReturnValueOnce(request.promise)
            .mockResolvedValueOnce([SECOND_CONTACT]);

        const oldRequest = store.getState().fetchContacts();

        await Promise.resolve();

        store.getState().reset();

        await store.getState().fetchContacts();

        request.resolve([CONTACT]);

        await oldRequest;

        expect(store.getState().contacts).toEqual([
            SECOND_CONTACT,
        ]);
    });
});