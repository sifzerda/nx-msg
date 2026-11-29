/* @jest-environment jsdom */
// src/__tests__/useReplyMessages.test.js

import { jest } from "@jest/globals";
import {
  renderHook,
  waitFor,
  act,
} from "@testing-library/react";

const getMessagesByIds = jest.fn();

jest.doMock("@/lib/messages", () => ({
  getMessagesByIds,
}));

const useReplyMessages = require("@/hooks/useReplyMessages").default;

const CHAT_ID = "chat-1";
const EMPTY = [];

function message(id, replyTo = null) {
  return {
    id,
    conversation_id: CHAT_ID,
    sender_id: "user-1",
    content: `Message ${id}`,
    reply_to_id: replyTo,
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

beforeEach(() => {
  jest.resetAllMocks();
  getMessagesByIds.mockResolvedValue([]);
});

describe("useReplyMessages", () => {
  test("returns an empty map when there are no messages", () => {
    const { result } = renderHook(() =>
      useReplyMessages(CHAT_ID, EMPTY)
    );

    expect(result.current.size).toBe(0);
    expect(getMessagesByIds).not.toHaveBeenCalled();
  });

  test("does not fetch when messages have no replies", () => {
    const messages = [
      message("1"),
      message("2"),
    ];

    const { result } = renderHook(() =>
      useReplyMessages(CHAT_ID, messages)
    );

    expect(result.current.size).toBe(0);
    expect(getMessagesByIds).not.toHaveBeenCalled();
  });

  test("resolves quoted messages already loaded", () => {
    const original = message("1");

    const messages = [
      original,
      message("2", "1"),
    ];

    const { result } = renderHook(() =>
      useReplyMessages(CHAT_ID, messages)
    );

    expect(result.current.get("1")).toBe(original);
    expect(getMessagesByIds).not.toHaveBeenCalled();
  });

  test("returns only referenced messages", () => {
    const messages = [
      message("1"),
      message("2"),
      message("3", "1"),
    ];

    const { result } = renderHook(() =>
      useReplyMessages(CHAT_ID, messages)
    );

    expect(result.current.size).toBe(1);
    expect(result.current.has("1")).toBe(true);
    expect(result.current.has("2")).toBe(false);
    expect(result.current.has("3")).toBe(false);
  });

  test("fetches a missing quoted message", async () => {
    const original = message("original");

    getMessagesByIds.mockResolvedValue([original]);

    const messages = [
      message("1", "original"),
    ];

    const { result } = renderHook(() =>
      useReplyMessages(CHAT_ID, messages)
    );

    await waitFor(() => {
      expect(result.current.get("original"))
        .toEqual(original);
    });

    expect(getMessagesByIds).toHaveBeenCalledWith(
      CHAT_ID,
      ["original"]
    );
  });

  test("deduplicates multiple replies to the same message", async () => {
    getMessagesByIds.mockResolvedValue([
      message("original"),
    ]);

    const messages = [
      message("1", "original"),
      message("2", "original"),
      message("3", "original"),
    ];

    const { result } = renderHook(() =>
      useReplyMessages(CHAT_ID, messages)
    );

    await waitFor(() => {
      expect(result.current.has("original")).toBe(true);
    });

    expect(getMessagesByIds).toHaveBeenCalledTimes(1);

    expect(getMessagesByIds).toHaveBeenCalledWith(
      CHAT_ID,
      ["original"]
    );
  });

  test("caches successfully fetched messages", async () => {
    getMessagesByIds.mockResolvedValue([
      message("original"),
    ]);

    const { result, rerender } = renderHook(
      ({ messages }) =>
        useReplyMessages(CHAT_ID, messages),
      {
        initialProps: {
          messages: [message("1", "original")],
        },
      }
    );

    await waitFor(() => {
      expect(result.current.has("original")).toBe(true);
    });

    rerender({
      messages: [
        message("1", "original"),
        message("2", "original"),
      ],
    });

    expect(getMessagesByIds).toHaveBeenCalledTimes(1);
  });

  test("caches unavailable quoted messages as null", async () => {
    const { result, rerender } = renderHook(
      ({ messages }) =>
        useReplyMessages(CHAT_ID, messages),
      {
        initialProps: {
          messages: [message("1", "missing")],
        },
      }
    );

    await waitFor(() => {
      expect(result.current.get("missing")).toBeNull();
    });

    rerender({
      messages: [
        message("1", "missing"),
        message("2", "missing"),
      ],
    });

    expect(getMessagesByIds).toHaveBeenCalledTimes(1);
  });

  test("prefers loaded messages over cached copies", async () => {
    getMessagesByIds.mockResolvedValue([
      message("original"),
    ]);

    const { result, rerender } = renderHook(
      ({ messages }) =>
        useReplyMessages(CHAT_ID, messages),
      {
        initialProps: {
          messages: [message("1", "original")],
        },
      }
    );

    await waitFor(() => {
      expect(result.current.has("original")).toBe(true);
    });

    const updated = {
      ...message("original"),
      content: "Updated content",
    };

    rerender({
      messages: [
        updated,
        message("1", "original"),
      ],
    });

    expect(result.current.get("original")).toBe(updated);
    expect(getMessagesByIds).toHaveBeenCalledTimes(1);
  });

  test("limits requests to batches of 100 IDs", async () => {
    const messages = Array.from(
      { length: 205 },
      (_, index) =>
        message(`reply-${index}`, `original-${index}`)
    );

    const { result } = renderHook(() =>
      useReplyMessages(CHAT_ID, messages)
    );

    await waitFor(() => {
      expect(result.current.size).toBe(205);
    });

    expect(getMessagesByIds).toHaveBeenCalledTimes(3);

    const sizes = getMessagesByIds.mock.calls.map(
      ([, ids]) => ids.length
    );

    expect(sizes).toEqual([100, 100, 5]);
  });

  test("reuses requests that are already pending", async () => {
    const request = deferred();

    getMessagesByIds.mockReturnValue(request.promise);

    const { result, rerender } = renderHook(
      ({ messages }) =>
        useReplyMessages(CHAT_ID, messages),
      {
        initialProps: {
          messages: [message("1", "original")],
        },
      }
    );

    await waitFor(() => {
      expect(getMessagesByIds).toHaveBeenCalledTimes(1);
    });

    rerender({
      messages: [
        message("1", "original"),
        message("2", "original"),
      ],
    });

    await act(async () => {
      request.resolve([message("original")]);
    });

    expect(result.current.has("original")).toBe(true);
    expect(getMessagesByIds).toHaveBeenCalledTimes(1);
  });

  test("ignores stale results after switching conversations", async () => {
    const oldRequest = deferred();

    getMessagesByIds
      .mockReturnValueOnce(oldRequest.promise)
      .mockResolvedValueOnce([message("new-original")]);

    const { result, rerender } = renderHook(
      ({ conversationId, messages }) =>
        useReplyMessages(conversationId, messages),
      {
        initialProps: {
          conversationId: "chat-1",
          messages: [message("1", "old-original")],
        },
      }
    );

    await waitFor(() => {
      expect(getMessagesByIds).toHaveBeenCalledTimes(1);
    });

    rerender({
      conversationId: "chat-2",
      messages: [message("2", "new-original")],
    });

    await waitFor(() => {
      expect(result.current.has("new-original")).toBe(true);
    });

    await act(async () => {
      oldRequest.resolve([message("old-original")]);
    });

    expect(result.current.has("old-original")).toBe(false);
    expect(result.current.has("new-original")).toBe(true);
  });

  test("does not fetch without a conversation ID", () => {
    const messages = [message("1", "original")];

    renderHook(() =>
      useReplyMessages(null, messages)
    );

    expect(getMessagesByIds).not.toHaveBeenCalled();
  });

  test("handles failed requests without crashing", async () => {
    const error = new Error("Network failure");

    const consoleSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});

    try {
      getMessagesByIds.mockRejectedValue(error);

      const messages = [message("1", "original")];

      const { result } = renderHook(() =>
        useReplyMessages(CHAT_ID, messages)
      );

      await waitFor(() => {
        expect(consoleSpy).toHaveBeenCalledWith(
          "Failed to load quoted messages:",
          error
        );
      });

      expect(result.current.has("original")).toBe(false);
    } finally {
      consoleSpy.mockRestore();
    }
  });
});