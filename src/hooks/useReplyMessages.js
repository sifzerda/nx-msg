// src/hooks/useReplyMessages.js
// This hook resolves quoted messages

"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { getMessagesByIds } from "@/lib/messages";

const EMPTY_MAP = new Map();
const MAX_CACHE_SIZE = 500;
const BATCH_SIZE = 100;

/* -------------------- HELPERS -------------------- */

function indexMessages(messages) {
  const messageMap = new Map();
  const requiredIds = new Set();

  for (const message of messages) {
    messageMap.set(message.id, message);

    if (message.reply_to_id) {
      requiredIds.add(message.reply_to_id);
    }
  }

  return {
    messageMap,
    requiredIds,
  };
}

function getMissingKey(
  requiredIds,
  messageMap,
  cache
) {
  const missing = [];

  for (const id of requiredIds) {
    if (!messageMap.has(id) && !cache.has(id)) {
      missing.push(id);
    }
  }

  return missing.sort().join(",");
}

function pruneCache(cache, requiredIds) {
  if (cache.size <= MAX_CACHE_SIZE) return;

  for (const id of cache.keys()) {
    if (!requiredIds.has(id)) {
      cache.delete(id);
    }

    if (cache.size <= MAX_CACHE_SIZE) {
      break;
    }
  }
}

function requestMessages(
  requests,
  conversationId,
  ids
) {
  const pending = new Set();
  const missing = [];

  for (const id of ids) {
    const request = requests.get(
      `${conversationId}:${id}`
    );

    if (request) {
      pending.add(request);
    } else {
      missing.push(id);
    }
  }

  for (
    let offset = 0;
    offset < missing.length;
    offset += BATCH_SIZE
  ) {
    const batch = missing.slice(
      offset,
      offset + BATCH_SIZE
    );

    const request = Promise.resolve()
      .then(() =>
        getMessagesByIds(conversationId, batch)
      )
      .then((messages) => {
        const result = new Map();

        for (const id of batch) {
          result.set(id, null);
        }

        for (const message of messages) {
          if (result.has(message.id)) {
            result.set(message.id, message);
          }
        }

        return result;
      })
      .finally(() => {
        for (const id of batch) {
          const key = `${conversationId}:${id}`;

          if (requests.get(key) === request) {
            requests.delete(key);
          }
        }
      });

    for (const id of batch) {
      requests.set(
        `${conversationId}:${id}`,
        request
      );
    }

    pending.add(request);
  }

  return pending;
}

/* -------------------- HOOK -------------------- */

export default function useReplyMessages(
  conversationId,
  messages
) {
  const requestsRef = useRef(new Map());

  const [cached, setCached] = useState({
    conversationId: null,
    messages: EMPTY_MAP,
  });

  const cachedMessages =
    cached.conversationId === conversationId
      ? cached.messages
      : EMPTY_MAP;

  const {
    messageMap,
    requiredIds,
  } = useMemo(
    () => indexMessages(messages),
    [messages]
  );

  const missingKey = useMemo(
    () =>
      getMissingKey(
        requiredIds,
        messageMap,
        cachedMessages
      ),
    [requiredIds, messageMap, cachedMessages]
  );

  useEffect(() => {
    if (!conversationId || !missingKey) return;

    let active = true;

    const pending = requestMessages(
      requestsRef.current,
      conversationId,
      missingKey.split(",")
    );

    async function loadMessages() {
      const results = await Promise.allSettled(
        pending
      );

      if (!active) return;

      const resolved = new Map();

      for (const result of results) {
        if (result.status === "rejected") {
          console.error(
            "Failed to load quoted messages:",
            result.reason
          );

          continue;
        }

        for (const [id, message] of result.value) {
          resolved.set(id, message);
        }
      }

      if (!resolved.size) return;

      setCached((current) => {
        const previous =
          current.conversationId === conversationId
            ? current.messages
            : EMPTY_MAP;

        const next = new Map(previous);

        for (const [id, message] of resolved) {
          next.set(id, message);
        }

        pruneCache(next, requiredIds);

        return {
          conversationId,
          messages: next,
        };
      });
    }

    void loadMessages();

    return () => {
      active = false;
    };
  }, [
    conversationId,
    missingKey,
    requiredIds,
  ]);

  return useMemo(() => {
    if (!requiredIds.size) {
      return EMPTY_MAP;
    }

    const resolved = new Map();

    for (const id of requiredIds) {
      if (messageMap.has(id)) {
        resolved.set(id, messageMap.get(id));
      } else if (cachedMessages.has(id)) {
        resolved.set(id, cachedMessages.get(id));
      }
    }

    return resolved;
  }, [
    requiredIds,
    messageMap,
    cachedMessages,
  ]);
}