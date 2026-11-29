/* @jest-environment jsdom*/
// src/__tests__/ChatWindow.test.jsx

import { jest } from "@jest/globals";
import {
  render,
  screen,
  fireEvent,
  act,
} from "@testing-library/react";

import "@testing-library/jest-dom";
import { create } from "zustand";

const USER_ID = "user-1";
const OTHER_ID = "user-2";
const CHAT_ID = "chat-1";

const EMPTY_ARRAY = [];
const EMPTY_OBJECT = {};
const EMPTY_MAP = new Map();

const openChat = jest.fn();
const closeChat = jest.fn();
const clearReply = jest.fn();
const setReplyTo = jest.fn();

const notifyTyping = jest.fn();
const stopTyping = jest.fn();
const toggleReaction = jest.fn();

const exportChatLog = jest.fn();

const getMessageProfiles = jest.fn(
  async () => ({})
);

const NOW = new Date(2026, 10, 29, 12);

const useChatStore = create(() => ({}));

const useConversationMembers = jest.fn();
const useTypingIndicator = jest.fn();
const useReplyMessages = jest.fn();
const useMessageReactions = jest.fn();

jest.doMock("@/store/useChatStore", () => ({
  __esModule: true,
  default: useChatStore,
}));

jest.doMock("@/hooks/useConversationMembers", () => ({
  __esModule: true,
  default: useConversationMembers,
}));

jest.doMock("@/hooks/useTypingIndicator", () => ({
  __esModule: true,
  default: useTypingIndicator,
}));

jest.doMock("@/hooks/useReplyMessages", () => ({
  __esModule: true,
  default: useReplyMessages,
}));

jest.doMock("@/hooks/useMessageReactions", () => ({
  __esModule: true,
  default: useMessageReactions,
}));

jest.doMock("@/hooks/useCurrentDay", () => ({
  __esModule: true,
  default: () => NOW,
}));

jest.doMock("@/lib/messageProfiles", () => ({
  getMessageProfiles,
}));

jest.doMock("@/lib/chatExport", () => ({
  exportChatLog,
}));

jest.doMock("@/components/MessageBubble", () => ({
  __esModule: true,

  default: ({
    message,
    isOwn,
    isRead,
    groupReadCount,
    groupRecipientCount,
    quotedMessage,
    quotedSenderName,
    onReply,
  }) => (
    <article
      data-testid={`bubble-${message.id}`}
      data-own={String(isOwn)}
      data-read={String(isRead)}
      data-group-read={groupReadCount}
      data-group-total={groupRecipientCount}
    >
      <span>{message.content}</span>

      {quotedMessage && (
        <span>
          {quotedSenderName}: {quotedMessage.content}
        </span>
      )}

      {onReply && (
        <button onClick={() => onReply(message)}>
          Reply to {message.id}
        </button>
      )}
    </article>
  ),
}));

jest.doMock("@/components/MessageInput", () => ({
  __esModule: true,
  default: () => <div data-testid="composer" />,
}));

jest.doMock("@/components/BlockedComposer", () => ({
  __esModule: true,
  default: () => <div data-testid="blocked-composer" />,
}));

jest.doMock("@/components/extras/ChatBlockMenu", () => ({
  __esModule: true,
  default: () => <div data-testid="block-menu" />,
}));

jest.doMock("@/components/extras/ConversationSearch", () => ({
  __esModule: true,

  default: ({ onClose }) => (
    <div data-testid="conversation-search">
      <button onClick={onClose}>
        Close search
      </button>
    </div>
  ),
}));

const ChatWindow =
  require("@/components/ChatWindow").default;

function createMessage(overrides = {}) {
  return {
    id: "message-1",
    conversation_id: CHAT_ID,
    sender_id: USER_ID,
    content: "Hello world",
    created_at: new Date(
      2026, 10, 29, 10
    ).toISOString(),
    reply_to_id: null,
    ...overrides,
  };
}

function createChat(overrides = {}) {
  return {
    id: CHAT_ID,
    type: "private",
    other_user_id: OTHER_ID,
    other_display_name: "Alex",
    can_send_messages: true,
    is_blocked_by_me: false,
    ...overrides,
  };
}

function updateStore(values) {
  act(() => {
    useChatStore.setState(values);
  });
}

function renderChat(props = {}) {
  return render(
    <ChatWindow
      conversationId={CHAT_ID}
      userId={USER_ID}
      {...props}
    />
  );
}

function setGroup(receiptMembers = []) {
  useChatStore.setState({
    conversations: [
      createChat({
        type: "group",
        group_name: "Test Group",
        member_count: receiptMembers.length + 1,
      }),
    ],
  });

  useConversationMembers.mockReturnValue({
    otherMembers: EMPTY_ARRAY,
    profiles: EMPTY_OBJECT,
    receiptMembers,
    recipientReadTime: 0,
    loading: false,
    error: null,
  });
}

beforeEach(() => {
  jest.clearAllMocks();

  openChat.mockResolvedValue(true);
  exportChatLog.mockResolvedValue(undefined);

  useChatStore.setState({
    activeChatId: CHAT_ID,
    messages: [],
    conversations: [createChat()],
    loading: false,
    error: null,
    replyTo: null,
    openChat,
    closeChat,
    clearReply,
    setReplyTo,
  }, true);

  useConversationMembers.mockReturnValue({
    otherMembers: EMPTY_ARRAY,
    profiles: EMPTY_OBJECT,
    receiptMembers: EMPTY_ARRAY,
    recipientReadTime: 0,
    loading: false,
    error: null,
  });

  useTypingIndicator.mockReturnValue({
    typingUsers: EMPTY_ARRAY,
    notifyTyping,
    stopTyping,
  });

  useReplyMessages.mockReturnValue(EMPTY_MAP);

  useMessageReactions.mockReturnValue({
    reactionsByMessage: EMPTY_MAP,
    toggleReaction,
    reactionError: null,
  });
});

describe("ChatWindow", () => {
  test("opens the conversation on mount", () => {
    renderChat();

    expect(openChat).toHaveBeenCalledWith(CHAT_ID);
  });

  test("closes the conversation on unmount", () => {
    const { unmount } = renderChat();

    unmount();

    expect(closeChat).toHaveBeenCalledWith(CHAT_ID);
  });

  test("switches conversation sessions", () => {
    const { rerender } = renderChat();

    rerender(
      <ChatWindow
        conversationId="chat-2"
        userId={USER_ID}
      />
    );

    expect(closeChat).toHaveBeenCalledWith(CHAT_ID);
    expect(openChat).toHaveBeenLastCalledWith("chat-2");
  });

  test("displays the private conversation name", () => {
    renderChat();

    expect(
      screen.getByRole("heading", { name: "Alex" })
    ).toBeInTheDocument();
  });

  test("displays the group name and member count", () => {
    setGroup([
      { userId: "2", joinedTime: 1, readTime: 0 },
      { userId: "3", joinedTime: 1, readTime: 0 },
    ]);

    renderChat();

    expect(
      screen.getByRole("heading", { name: "Test Group" })
    ).toBeInTheDocument();

    expect(
      screen.getByText("3 members")
    ).toBeInTheDocument();
  });

  test("displays the empty conversation message", () => {
    renderChat();

    expect(
      screen.getByText("No messages yet. Say hello!")
    ).toBeInTheDocument();
  });

  test("displays the loading state", () => {
    useChatStore.setState({ loading: true });

    renderChat();

    expect(
      screen.getByText("Loading messages...")
    ).toBeInTheDocument();
  });

  test("displays conversation errors", () => {
    useChatStore.setState({
      error: "Unable to load messages",
    });

    renderChat();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent("Unable to load messages");
  });

  test("renders messages belonging to the active conversation", () => {
    useChatStore.setState({
      messages: [createMessage()],
    });

    renderChat();

    expect(
      screen.getByText("Hello world")
    ).toBeInTheDocument();
  });

  test("does not display another conversation's messages", () => {
    useChatStore.setState({
      activeChatId: "different-chat",
      messages: [createMessage()],
    });

    renderChat();

    expect(
      screen.queryByText("Hello world")
    ).not.toBeInTheDocument();
  });

  test("updates when a new message arrives", () => {
    renderChat();

    updateStore({
      messages: [createMessage()],
    });

    expect(
      screen.getByText("Hello world")
    ).toBeInTheDocument();
  });

  test("identifies outgoing messages", () => {
    useChatStore.setState({
      messages: [createMessage()],
    });

    renderChat();

    expect(
      screen.getByTestId("bubble-message-1")
    ).toHaveAttribute("data-own", "true");
  });

  test("identifies incoming messages", () => {
    useChatStore.setState({
      messages: [
        createMessage({ sender_id: OTHER_ID }),
      ],
    });

    renderChat();

    expect(
      screen.getByTestId("bubble-message-1")
    ).toHaveAttribute("data-own", "false");
  });

  test("displays the current day separator", () => {
    useChatStore.setState({
      messages: [createMessage()],
    });

    renderChat();

    expect(
      screen.getByText("Today")
    ).toBeInTheDocument();
  });

  test("marks outgoing private messages as read", () => {
    const message = createMessage();

    useChatStore.setState({
      messages: [message],
    });

    useConversationMembers.mockReturnValue({
      otherMembers: EMPTY_ARRAY,
      profiles: EMPTY_OBJECT,
      receiptMembers: EMPTY_ARRAY,
      recipientReadTime:
        Date.parse(message.created_at) + 1000,
      loading: false,
      error: null,
    });

    renderChat();

    expect(
      screen.getByTestId("bubble-message-1")
    ).toHaveAttribute("data-read", "true");
  });

  test("keeps private messages unread when the receipt is older", () => {
    const message = createMessage();

    useChatStore.setState({
      messages: [message],
    });

    useConversationMembers.mockReturnValue({
      otherMembers: EMPTY_ARRAY,
      profiles: EMPTY_OBJECT,
      receiptMembers: EMPTY_ARRAY,
      recipientReadTime:
        Date.parse(message.created_at) - 1000,
      loading: false,
      error: null,
    });

    renderChat();

    expect(
      screen.getByTestId("bubble-message-1")
    ).toHaveAttribute("data-read", "false");
  });

  test("calculates group read counts", () => {
    const message = createMessage();
    const time = Date.parse(message.created_at);

    setGroup([
      {
        userId: "2",
        joinedTime: time - 5000,
        readTime: time + 1000,
      },
      {
        userId: "3",
        joinedTime: time - 5000,
        readTime: 0,
      },
    ]);

    useChatStore.setState({
      messages: [message],
    });

    renderChat();

    const bubble = screen.getByTestId("bubble-message-1");

    expect(bubble).toHaveAttribute("data-group-read", "1");
    expect(bubble).toHaveAttribute("data-group-total", "2");
  });

  test("excludes members who joined after the message", () => {
    const message = createMessage();
    const time = Date.parse(message.created_at);

    setGroup([
      {
        userId: "2",
        joinedTime: time - 5000,
        readTime: time + 1000,
      },
      {
        userId: "3",
        joinedTime: time + 5000,
        readTime: time + 6000,
      },
    ]);

    useChatStore.setState({
      messages: [message],
    });

    renderChat();

    const bubble = screen.getByTestId("bubble-message-1");

    expect(bubble).toHaveAttribute("data-group-read", "1");
    expect(bubble).toHaveAttribute("data-group-total", "1");
  });

  test("includes receipts with an exact matching timestamp", () => {
    const message = createMessage();
    const time = Date.parse(message.created_at);

    setGroup([
      {
        userId: "2",
        joinedTime: time,
        readTime: time,
      },
    ]);

    useChatStore.setState({
      messages: [message],
    });

    renderChat();

    const bubble = screen.getByTestId("bubble-message-1");

    expect(bubble).toHaveAttribute("data-group-read", "1");
    expect(bubble).toHaveAttribute("data-group-total", "1");
  });

  test("handles invalid membership timestamps", () => {
    const message = createMessage();
    const time = Date.parse(message.created_at);

    setGroup([
      {
        userId: "2",
        joinedTime: 0,
        readTime: time + 1000,
      },
      {
        userId: "3",
        joinedTime: time - 5000,
        readTime: 0,
      },
    ]);

    useChatStore.setState({
      messages: [message],
    });

    renderChat();

    const bubble = screen.getByTestId("bubble-message-1");

    expect(bubble).toHaveAttribute("data-group-read", "0");
    expect(bubble).toHaveAttribute("data-group-total", "1");
  });

  test("does not display group receipts on incoming messages", () => {
    setGroup();

    useChatStore.setState({
      messages: [
        createMessage({ sender_id: OTHER_ID }),
      ],
    });

    renderChat();

    expect(
      screen.getByTestId("bubble-message-1")
    ).not.toHaveAttribute("data-group-read");
  });

  test("does not display receipts while membership is loading", () => {
    setGroup();

    useConversationMembers.mockReturnValue({
      otherMembers: EMPTY_ARRAY,
      profiles: EMPTY_OBJECT,
      receiptMembers: EMPTY_ARRAY,
      recipientReadTime: 0,
      loading: true,
      error: null,
    });

    useChatStore.setState({
      messages: [createMessage()],
    });

    renderChat();

    expect(
      screen.getByTestId("bubble-message-1")
    ).not.toHaveAttribute("data-group-read");
  });

  test("displays the membership error", () => {
    useConversationMembers.mockReturnValue({
      otherMembers: EMPTY_ARRAY,
      profiles: EMPTY_OBJECT,
      receiptMembers: EMPTY_ARRAY,
      recipientReadTime: 0,
      loading: false,
      error: "Membership error",
    });

    renderChat();

    expect(
      screen.getByText(
        "Unable to synchronise conversation members."
      )
    ).toBeInTheDocument();
  });

  test("displays quoted message content", () => {
    const original = createMessage({
      id: "original",
      content: "Original content",
      sender_id: OTHER_ID,
    });

    useReplyMessages.mockReturnValue(
      new Map([["original", original]])
    );

    useChatStore.setState({
      messages: [
        createMessage({ reply_to_id: "original" }),
      ],
    });

    renderChat();

    expect(
      screen.getByText("Alex: Original content")
    ).toBeInTheDocument();
  });

  test("sets the reply target", () => {
    const message = createMessage();

    useChatStore.setState({
      messages: [message],
    });

    renderChat();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Reply to message-1",
      })
    );

    expect(setReplyTo).toHaveBeenCalledWith(message);
  });

  test("displays the private typing indicator", () => {
    useTypingIndicator.mockReturnValue({
      typingUsers: [OTHER_ID],
      notifyTyping,
      stopTyping,
    });

    renderChat();

    expect(
      screen.getByText("Alex is typing...")
    ).toBeInTheDocument();
  });

  test("displays the composer when messaging is permitted", () => {
    renderChat();

    expect(
      screen.getByTestId("composer")
    ).toBeInTheDocument();

    expect(
      screen.queryByTestId("blocked-composer")
    ).not.toBeInTheDocument();
  });

  test("displays the blocked composer when messaging is unavailable", () => {
    useChatStore.setState({
      conversations: [
        createChat({
          can_send_messages: false,
          is_blocked_by_me: true,
        }),
      ],
    });

    renderChat();

    expect(
      screen.getByTestId("blocked-composer")
    ).toBeInTheDocument();

    expect(
      screen.queryByTestId("composer")
    ).not.toBeInTheDocument();

    expect(stopTyping).toHaveBeenCalled();
    expect(clearReply).toHaveBeenCalled();
  });

  test("disables replying in blocked conversations", () => {
    useChatStore.setState({
      conversations: [
        createChat({ can_send_messages: false }),
      ],
      messages: [createMessage()],
    });

    renderChat();

    expect(
      screen.queryByRole("button", {
        name: "Reply to message-1",
      })
    ).not.toBeInTheDocument();
  });

  test("opens and closes conversation search", () => {
    renderChat();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Search conversation",
      })
    );

    expect(
      screen.getByTestId("conversation-search")
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Close search",
      })
    );

    expect(
      screen.queryByTestId("conversation-search")
    ).not.toBeInTheDocument();
  });

  test("exports the conversation history", async () => {
    renderChat();

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", {
          name: "Download chat log",
        })
      );
    });

    expect(exportChatLog).toHaveBeenCalledWith({
      id: CHAT_ID,
      name: "Alex",
      type: "private",
    });
  });

  test("displays export errors", async () => {
    const consoleSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});

    try {
      exportChatLog.mockRejectedValueOnce(
        new Error("Export failed")
      );

      renderChat();

      await act(async () => {
        fireEvent.click(
          screen.getByRole("button", {
            name: "Download chat log",
          })
        );
      });

      expect(
        screen.getByRole("alert")
      ).toHaveTextContent("Export failed");
    } finally {
      consoleSpy.mockRestore();
    }
  });
});