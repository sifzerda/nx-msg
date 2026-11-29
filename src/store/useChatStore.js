// src/store/useChatStore.js

import { create } from "zustand";
import { shallow } from "zustand/shallow";

import {
  getConversations,
  getMessages,
  sendMessage,
  markChatRead,
  validateMessage,
} from "@/lib/messages";

import { uploadAttachment } from "@/lib/extras/attachments";

/* -------------------- INITIAL STATE -------------------- */

const EMPTY_ARRAY = Object.freeze([]);

const CHAT_STATE = {
  activeChatId: null,
  messages: EMPTY_ARRAY,
  loading: false,
  error: null,
  replyTo: null,
};

const INITIAL_STATE = {
  ...CHAT_STATE,
  conversations: EMPTY_ARRAY,
  sending: false,
};

/* -------------------- REQUEST MANAGEMENT -------------------- */

let generation = 0;
let chatRequestId = 0;

let conversationRequest = null;
let messageSyncRequest = null;
let refreshPending = false;

const readRequests = new Map();

/* -------------------- MESSAGE HELPERS -------------------- */

function sameItems(a, b) {
  return (
    a.length === b.length &&
    a.every((item, index) => item === b[index])
  );
}

function compareMessages(a, b) {
  return (
    Date.parse(a.created_at) - Date.parse(b.created_at) ||
    a.id.localeCompare(b.id)
  );
}

function mergeMessages(existing, incoming) {
  if (!incoming.length) return existing;

  const knownIds = new Set(
    existing.map((message) => message.id)
  );

  const additions = [];

  for (const message of incoming) {
    if (knownIds.has(message.id)) continue;

    knownIds.add(message.id);
    additions.push(message);
  }

  if (!additions.length) return existing;

  return [...existing, ...additions].sort(compareMessages);
}

function insertMessage(messages, message) {
  if (messages.some((item) => item.id === message.id)) {
    return messages;
  }

  const last = messages.at(-1);

  // Fast path for chronological messages.
  if (!last || compareMessages(last, message) <= 0) {
    return [...messages, message];
  }

  // Binary search for out-of-order messages.
  let low = 0;
  let high = messages.length;

  while (low < high) {
    const middle = (low + high) >>> 1;

    if (compareMessages(messages[middle], message) <= 0) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }

  const next = [...messages];

  next.splice(low, 0, message);

  return next;
}

/* -------------------- CONVERSATION HELPERS -------------------- */

function reconcileConversations(previous, incoming) {
  const byId = new Map(
    previous.map((chat) => [chat.id, chat])
  );

  const next = incoming.map((chat) => {
    const existing = byId.get(chat.id);

    return existing && shallow(existing, chat)
      ? existing
      : chat;
  });

  return sameItems(previous, next) ? previous : next;
}

function canSendMessage(state, chatId) {
  return state.conversations.some(
    (chat) =>
      chat.id === chatId &&
      chat.can_send_messages === true
  );
}

function isPageVisible() {
  return (
    typeof document !== "undefined" &&
    document.visibilityState === "visible"
  );
}

/* -------------------- STORE -------------------- */

const useChatStore = create((set, get) => {

  /* -------------------- INTERNAL HELPERS -------------------- */

  function createChatGuard(chatId) {
    const currentGeneration = generation;
    const requestId = chatRequestId;

    return () =>
      currentGeneration === generation &&
      requestId === chatRequestId &&
      get().activeChatId === chatId;
  }

  function updateMessages(incoming) {
    const current = get().messages;
    const messages = mergeMessages(current, incoming);

    if (messages !== current) {
      set({ messages });
    }
  }

  function setError(error, fallback) {
    const message = error?.message || fallback;

    if (get().error !== message) {
      set({ error: message });
    }
  }

  /* -------------------- CONVERSATIONS -------------------- */

  function fetchConversations({ force = false } = {}) {
    if (conversationRequest) {
      if (force) {
        refreshPending = true;
      }

      return conversationRequest;
    }

    const currentGeneration = generation;

    const request = Promise.resolve()
      .then(async () => {
        let success = false;

        while (currentGeneration === generation) {
          refreshPending = false;

          try {
            const incoming = await getConversations();

            if (currentGeneration !== generation) {
              return false;
            }

            // A mutation occurred during the request.
            // Retrieve a fresh authoritative snapshot.
            if (refreshPending) continue;

            const current = get().conversations;

            const conversations = reconcileConversations(
              current,
              incoming
            );

            if (conversations !== current) {
              set({ conversations });
            }

            success = true;
          } catch (error) {
            if (currentGeneration !== generation) {
              return false;
            }

            success = false;

            setError(
              error,
              "Failed to refresh conversations"
            );
          }

          if (!refreshPending) break;
        }

        return (
          success &&
          currentGeneration === generation
        );
      })
      .finally(() => {
        if (conversationRequest === request) {
          conversationRequest = null;
        }
      });

    conversationRequest = request;

    return request;
  }

  /* -------------------- OPEN CHAT -------------------- */

  async function openChat(chatId) {
    chatRequestId++;

    const isCurrent = createChatGuard(chatId);

    set({
      ...CHAT_STATE,
      activeChatId: chatId,
      loading: true,
    });

    try {
      const messages = await getMessages(chatId);

      if (!isCurrent()) return;

      set((state) => ({
        messages: mergeMessages(
          state.messages,
          messages
        ),
        loading: false,
      }));

      if (isPageVisible()) {
        await get().markRead(chatId);
      }
    } catch (error) {
      if (isCurrent()) {
        setError(error, "Failed to load messages");
      }
    } finally {
      if (isCurrent() && get().loading) {
        set({ loading: false });
      }
    }
  }

  /* -------------------- SYNCHRONISE MESSAGES -------------------- */

  function syncMessages() {
    const chatId = get().activeChatId;

    if (!chatId) {
      return Promise.resolve(false);
    }

    const currentRequestId = chatRequestId;

    if (
      messageSyncRequest?.chatId === chatId &&
      messageSyncRequest?.requestId === currentRequestId
    ) {
      return messageSyncRequest.promise;
    }

    const isCurrent = createChatGuard(chatId);

    const entry = {
      chatId,
      requestId: currentRequestId,
      promise: null,
    };

    entry.promise = Promise.resolve()
      .then(async () => {
        if (!isCurrent()) return false;

        const incoming = await getMessages(chatId);

        if (!isCurrent()) return false;

        updateMessages(incoming);

        return true;
      })
      .catch((error) => {
        if (isCurrent()) {
          console.error(
            "Failed to synchronise messages:",
            error
          );
        }

        return false;
      })
      .finally(() => {
        if (messageSyncRequest === entry) {
          messageSyncRequest = null;
        }
      });

    messageSyncRequest = entry;

    return entry.promise;
  }

  /* -------------------- RECEIVE MESSAGE -------------------- */

  function receiveMessage(message) {
    const { activeChatId, messages } = get();

    if (
      !activeChatId ||
      !message?.id ||
      message.conversation_id !== activeChatId
    ) {
      return false;
    }

    const next = insertMessage(messages, message);

    if (next === messages) return false;

    set({ messages: next });

    return true;
  }

  /* -------------------- READ RECEIPTS -------------------- */

  function markRead(chatId) {
    if (!chatId) {
      return Promise.resolve(false);
    }

    const existing = readRequests.get(chatId);

    if (existing) {
      existing.pending = true;
      return existing.promise;
    }

    const currentGeneration = generation;

    const entry = {
      pending: false,
      promise: null,
    };

    entry.promise = Promise.resolve()
      .then(async () => {
        while (currentGeneration === generation) {
          entry.pending = false;

          await markChatRead(chatId);

          if (currentGeneration !== generation) {
            return false;
          }

          if (entry.pending) continue;

          const refreshed =
            await get().fetchConversations({
              force: true,
            });

          if (currentGeneration !== generation) {
            return false;
          }

          if (!entry.pending) {
            return refreshed === true;
          }
        }

        return false;
      })
      .catch((error) => {
        if (currentGeneration === generation) {
          setError(
            error,
            "Failed to mark messages as read"
          );
        }

        return false;
      })
      .finally(() => {
        if (readRequests.get(chatId) === entry) {
          readRequests.delete(chatId);
        }
      });

    readRequests.set(chatId, entry);

    return entry.promise;
  }

  /* -------------------- SEND MESSAGE -------------------- */

  async function send(
    content,
    attachmentFile = null,
    userId = null,
    gifId = null
  ) {
    const state = get();

    const {
      activeChatId: chatId,
      sending,
      replyTo,
    } = state;

    if (!chatId || sending) {
      return false;
    }

    if (
      typeof content === "string" &&
      !content.trim() &&
      !attachmentFile &&
      !gifId
    ) {
      return false;
    }

    const unavailable = "Messaging is unavailable in this conversation";

    let message;

    // Validate before uploading any attachments.
    try {
      if (!canSendMessage(state, chatId)) {
        throw new Error(unavailable);
      }

      message = validateMessage(
        content,
        attachmentFile,
        gifId
      );

      if (attachmentFile && !userId) {
        throw new Error("Missing user information");
      }
    } catch (error) {
      setError(error, "Invalid message");

      return false;
    }

    const currentGeneration = generation;

    const replyToId =
      replyTo?.conversation_id === chatId
        ? replyTo.id
        : null;

    set({
      sending: true,
      error: null,
    });

    try {
      const attachment = attachmentFile
        ? await uploadAttachment({
          conversationId: chatId,
          userId,
          file: attachmentFile,
        })
        : null;

      // Ignore operations belonging to a previous session.
      if (currentGeneration !== generation) {
        return false;
      }

      // Permissions may have changed during the upload.
      if (!canSendMessage(get(), chatId)) {
        throw new Error(unavailable);
      }

      const result = await sendMessage(
        chatId,
        message,
        replyToId,
        attachment,
        gifId
      );

      if (currentGeneration !== generation) {
        return false;
      }

      get().receiveMessage(result);

      const current = get();

      // Do not clear a newly selected reply.
      if (
        current.activeChatId === chatId &&
        current.replyTo === replyTo &&
        current.replyTo !== null
      ) {
        set({ replyTo: null });
      }

      void get().fetchConversations({ force: true });

      return true;
    } catch (error) {
      if (currentGeneration === generation) {
        if (get().activeChatId === chatId) {
          setError(error, "Failed to send message");
        }

        // Refresh permissions after an authorization failure.
        if (error?.code === "42501") {
          void get().fetchConversations({ force: true });
        }
      }

      return false;
    } finally {
      if (currentGeneration === generation) {
        set({ sending: false });
      }
    }
  }

  /* -------------------- CLOSE CHAT -------------------- */

  function closeChat(chatId) {
    if (get().activeChatId !== chatId) return;

    chatRequestId++;

    set({ ...CHAT_STATE });
  }

  /* -------------------- REPLIES -------------------- */

  function setReplyTo(message) {
    const { activeChatId, replyTo } = get();

    const next = message ?? null;

    if (
      next &&
      (!activeChatId || next.conversation_id !== activeChatId)
    ) {
      return;
    }

    if (replyTo !== next) {
      set({ replyTo: next });
    }
  }

  function clearReply() {
    setReplyTo(null);
  }

  /* -------------------- RESET -------------------- */

  function reset() {
    generation++;
    chatRequestId++;

    conversationRequest = null;
    messageSyncRequest = null;
    refreshPending = false;

    readRequests.clear();

    const state = get();

    const changed = Object.entries(INITIAL_STATE).some(
      ([key, value]) => !Object.is(state[key], value)
    );

    if (changed) {
      set(INITIAL_STATE);
    }
  }

  /* -------------------- PUBLIC INTERFACE -------------------- */

  return {
    ...INITIAL_STATE,

    fetchConversations,
    openChat,
    closeChat,
    syncMessages,
    receiveMessage,
    markRead,
    send,
    setReplyTo,
    clearReply,
    reset,
  };
});

export default useChatStore;