/** @jest-environment jsdom */
// src/__tests__/MessageBubble.test.jsx

import {
  describe,
  test,
  expect,
  jest,
} from "@jest/globals";

import {
  render,
  screen,
  fireEvent,
  within,
} from "@testing-library/react";

import "@testing-library/jest-dom";

/* -------------------- MOCK MEDIA -------------------- */

jest.doMock(
  "@/components/extras/MessageAttachment",
  () => ({
    __esModule: true,

    default: ({
      type,
      path,
      name,
      size,
      userId,
    }) => (
      <div
        data-testid="message-attachment"
        data-type={type}
        data-path={path}
        data-size={size}
        data-user-id={userId}
      >
        {name}
      </div>
    ),
  })
);

jest.doMock(
  "@/components/extras/GifMessage",
  () => ({
    __esModule: true,

    default: ({ gifId }) => (
      <div
        data-testid="gif-message"
        data-gif-id={gifId}
      />
    ),
  })
);

jest.doMock(
  "@/components/extras/LinkPreview",
  () => ({
    __esModule: true,

    default: ({
      messageId,
      userId,
      url,
    }) => (
      <div
        data-testid="link-preview"
        data-message-id={messageId}
        data-user-id={userId}
        data-url={url}
      />
    ),
  })
);

const MessageBubble =
  require("@/components/MessageBubble").default;

const {
  QUICK_REACTIONS,
  REACTION_LABELS,
} = require("@/constants/messages");

/* -------------------- FIXTURES -------------------- */

const USER_ID = "user-1";
const OTHER_USER = "user-2";

const CREATED_AT = "2026-11-29T10:00:00.000Z";
const MESSAGE_TIME = Date.parse(CREATED_AT);

const FIRST_REACTION = QUICK_REACTIONS[0];

const MESSAGE = Object.freeze({
  id: "message-1",
  sender_id: OTHER_USER,
  content: "Hello world",
  created_at: CREATED_AT,
  mentions: [],
  reply_to_id: null,
  gif_id: null,
  attachment_type: null,
  attachment_path: null,
  attachment_name: null,
  attachment_size: null,
});

const RECEIPT_MEMBERS = [
  {
    userId: "user-john",
    name: "John",
    joinedTime: MESSAGE_TIME - 1000,
    readTime: MESSAGE_TIME + 1000,
  },
  {
    userId: "user-jane",
    name: "Jane",
    joinedTime: MESSAGE_TIME - 1000,
    readTime: 0,
  },
  {
    userId: "user-late",
    name: "Late member",
    joinedTime: MESSAGE_TIME + 1000,
    readTime: MESSAGE_TIME + 2000,
  },
];

function setup(props = {}) {
  const mergedProps = {
    message: MESSAGE,
    userId: USER_ID,
    isOwn: false,
    isRead: false,
    ...props,
  };

  const result = render(
    <MessageBubble {...mergedProps} />
  );

  return {
    ...result,

    update(nextProps) {
      Object.assign(mergedProps, nextProps);

      result.rerender(
        <MessageBubble {...mergedProps} />
      );
    },
  };
}

/* -------------------- TEXT RENDERING -------------------- */

describe("MessageBubble text", () => {
  test("renders ordinary message content", () => {
    setup();

    expect(
      screen.getByText("Hello world")
    ).toBeInTheDocument();
  });

  test("renders a message timestamp", () => {
    const { container } = setup();

    const time = container.querySelector("time");

    expect(time).toHaveAttribute(
      "datetime",
      CREATED_AT
    );

    expect(time.textContent).not.toBe("");
  });

  test("handles invalid timestamps", () => {
    const { container } = setup({
      message: {
        ...MESSAGE,
        created_at: "invalid",
      },
    });

    expect(
      container.querySelector("time")
    ).toBeEmptyDOMElement();
  });

  test("handles empty content", () => {
    const { container } = setup({
      message: {
        ...MESSAGE,
        content: "",
      },
    });

    expect(
      container.querySelector("p")
    ).not.toBeInTheDocument();
  });

  test("handles whitespace-only content", () => {
    const { container } = setup({
      message: {
        ...MESSAGE,
        content: "   ",
      },
    });

    expect(
      container.querySelector("p")
    ).not.toBeInTheDocument();
  });

  test("preserves multiline text", () => {
    const content = "First line\nSecond line";

    const { container } = setup({
      message: {
        ...MESSAGE,
        content,
      },
    });

    expect(
      container.querySelector("p").textContent
    ).toBe(content);
  });

  test("renders HTML as plain text", () => {
    const content = '<img src="invalid" onerror="alert(1)">';

    const { container } = setup({
      message: {
        ...MESSAGE,
        content,
      },
    });

    expect(
      screen.getByText(content)
    ).toBeInTheDocument();

    expect(
      container.querySelector("img")
    ).not.toBeInTheDocument();
  });

  test("updates when message content changes", () => {
    const { update } = setup();

    update({
      message: {
        ...MESSAGE,
        content: "Updated message",
      },
    });

    expect(
      screen.getByText("Updated message")
    ).toBeInTheDocument();

    expect(
      screen.queryByText("Hello world")
    ).not.toBeInTheDocument();
  });
});

/* -------------------- LINKS -------------------- */

describe("MessageBubble links", () => {
  test("renders clickable URLs", () => {
    setup({
      message: {
        ...MESSAGE,
        content: "Visit https://example.com",
      },
    });

    expect(
      screen.getByRole("link")
    ).toHaveAttribute(
      "href",
      "https://example.com/"
    );
  });

  test("opens links safely in another tab", () => {
    setup({
      message: {
        ...MESSAGE,
        content: "https://example.com",
      },
    });

    const link = screen.getByRole("link");

    expect(link).toHaveAttribute(
      "target",
      "_blank"
    );

    expect(link).toHaveAttribute(
      "rel",
      "noopener noreferrer"
    );
  });

  test("renders multiple URLs", () => {
    setup({
      message: {
        ...MESSAGE,
        content:
          "https://example.com https://example.org",
      },
    });

    expect(
      screen.getAllByRole("link")
    ).toHaveLength(2);
  });

  test("renders an eligible link preview", () => {
    setup({
      message: {
        ...MESSAGE,
        content: "https://example.com/article",
      },
    });

    const preview = screen.getByTestId(
      "link-preview"
    );

    expect(preview).toHaveAttribute(
      "data-message-id",
      MESSAGE.id
    );

    expect(preview).toHaveAttribute(
      "data-user-id",
      USER_ID
    );

    expect(preview).toHaveAttribute(
      "data-url",
      "https://example.com/article"
    );
  });

  test("does not render previews without a user ID", () => {
    setup({
      userId: null,
      message: {
        ...MESSAGE,
        content: "https://example.com/article",
      },
    });

    expect(
      screen.queryByTestId("link-preview")
    ).not.toBeInTheDocument();
  });

  test("does not render previews for ordinary text", () => {
    setup();

    expect(
      screen.queryByTestId("link-preview")
    ).not.toBeInTheDocument();
  });
});

/* -------------------- MEDIA -------------------- */

describe("MessageBubble media", () => {
  test("renders a GIF", () => {
    setup({
      message: {
        ...MESSAGE,
        content: "",
        gif_id: "gif-123",
      },
    });

    expect(
      screen.getByTestId("gif-message")
    ).toHaveAttribute(
      "data-gif-id",
      "gif-123"
    );
  });

  test("renders a GIF caption", () => {
    setup({
      message: {
        ...MESSAGE,
        content: "Funny GIF",
        gif_id: "gif-123",
      },
    });

    expect(
      screen.getByText("Funny GIF")
    ).toHaveClass("mt-2");
  });

  test.each(["image", "file"])(
    "renders a %s attachment",
    (type) => {
      setup({
        message: {
          ...MESSAGE,
          attachment_type: type,
          attachment_path: "chat/user/file",
          attachment_name: "attachment",
          attachment_size: 1024,
        },
      });

      const attachment = screen.getByTestId(
        "message-attachment"
      );

      expect(attachment).toHaveAttribute(
        "data-type",
        type
      );

      expect(attachment).toHaveAttribute(
        "data-path",
        "chat/user/file"
      );

      expect(attachment).toHaveAttribute(
        "data-size",
        "1024"
      );

      expect(attachment).toHaveAttribute(
        "data-user-id",
        USER_ID
      );

      expect(attachment).toHaveTextContent(
        "attachment"
      );
    }
  );

  test("ignores attachments without a path", () => {
    setup({
      message: {
        ...MESSAGE,
        attachment_type: "image",
        attachment_path: null,
      },
    });

    expect(
      screen.queryByTestId("message-attachment")
    ).not.toBeInTheDocument();
  });

  test("ignores unsupported attachment types", () => {
    setup({
      message: {
        ...MESSAGE,
        attachment_type: "unsupported",
        attachment_path: "some/path",
      },
    });

    expect(
      screen.queryByTestId("message-attachment")
    ).not.toBeInTheDocument();
  });

  test("does not render media for ordinary messages", () => {
    setup();

    expect(
      screen.queryByTestId("gif-message")
    ).not.toBeInTheDocument();

    expect(
      screen.queryByTestId("message-attachment")
    ).not.toBeInTheDocument();
  });
});

/* -------------------- REPLIES -------------------- */

describe("MessageBubble replies", () => {
  const quotedMessage = {
    id: "original-1",
    content: "Original text",
  };

  test("renders the reply action", () => {
    setup({
      onReply: jest.fn(),
    });

    expect(
      screen.getByRole("button", {
        name: "Reply to message",
      })
    ).toBeInTheDocument();
  });

  test("passes the message to the reply handler", () => {
    const onReply = jest.fn();

    setup({ onReply });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Reply to message",
      })
    );

    expect(onReply).toHaveBeenCalledWith(MESSAGE);
  });

  test("hides the reply action without a handler", () => {
    setup();

    expect(
      screen.queryByRole("button", {
        name: "Reply to message",
      })
    ).not.toBeInTheDocument();
  });

  test("renders quoted message content", () => {
    setup({
      message: {
        ...MESSAGE,
        reply_to_id: quotedMessage.id,
      },
      quotedMessage,
      quotedSenderName: "John",
    });

    expect(
      screen.getByText("Original text")
    ).toBeInTheDocument();

    expect(
      screen.getByText("John")
    ).toBeInTheDocument();
  });

  test("jumps to the quoted message", () => {
    const onJumpToMessage = jest.fn();

    setup({
      message: {
        ...MESSAGE,
        reply_to_id: quotedMessage.id,
      },
      quotedMessage,
      quotedSenderName: "John",
      onJumpToMessage,
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: /John Original text/,
      })
    );

    expect(
      onJumpToMessage
    ).toHaveBeenCalledWith(quotedMessage.id);
  });

  test("handles missing quoted messages", () => {
    setup({
      message: {
        ...MESSAGE,
        reply_to_id: "missing-message",
      },
    });

    expect(
      screen.getByText("Message unavailable")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button")
    ).toBeDisabled();
  });
});

/* -------------------- PRIVATE RECEIPTS -------------------- */

describe("MessageBubble private read receipts", () => {
  test("shows the sent indicator", () => {
    setup({
      isOwn: true,
      isRead: false,
    });

    expect(
      screen.getByLabelText("Sent")
    ).toBeInTheDocument();
  });

  test("shows the read indicator", () => {
    setup({
      isOwn: true,
      isRead: true,
    });

    expect(
      screen.getByLabelText("Read")
    ).toBeInTheDocument();
  });

  test("does not show receipts for incoming messages", () => {
    setup({
      isOwn: false,
      isRead: true,
    });

    expect(
      screen.queryByLabelText("Read")
    ).not.toBeInTheDocument();

    expect(
      screen.queryByLabelText("Sent")
    ).not.toBeInTheDocument();
  });

  test("allows read receipts to be hidden", () => {
    setup({
      isOwn: true,
      isRead: true,
      showReadStatus: false,
    });

    expect(
      screen.queryByLabelText("Read")
    ).not.toBeInTheDocument();
  });

  test("updates the read indicator", () => {
    const { update } = setup({
      isOwn: true,
      isRead: false,
    });

    update({ isRead: true });

    expect(
      screen.getByLabelText("Read")
    ).toBeInTheDocument();

    expect(
      screen.queryByLabelText("Sent")
    ).not.toBeInTheDocument();
  });
});

/* -------------------- GROUP RECEIPTS -------------------- */

describe("MessageBubble group read receipts", () => {
  function setupGroup(props = {}) {
    return setup({
      isOwn: true,
      showReadStatus: false,
      groupReadCount: 1,
      groupRecipientCount: 2,
      receiptMembers: RECEIPT_MEMBERS,
      ...props,
    });
  }

  function expand() {
    fireEvent.click(
      screen.getByRole("button", {
        name: /Seen by/,
      })
    );
  }

  test("renders the receipt summary", () => {
    setupGroup();

    expect(
      screen.getByRole("button", {
        name: "Seen by 1 of 2",
      })
    ).toBeInTheDocument();
  });

  test("starts with details collapsed", () => {
    setupGroup();

    expect(
      screen.queryByText("Read receipts")
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: /Seen by/,
      })
    ).toHaveAttribute(
      "aria-expanded",
      "false"
    );
  });

  test("expands receipt details", () => {
    setupGroup();

    expand();

    expect(
      screen.getByText("Read receipts")
    ).toBeInTheDocument();

    expect(
      screen.getByText("John")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Jane")
    ).toBeInTheDocument();
  });

  test("connects the button to the receipt details", () => {
    setupGroup();

    expand();

    const button = screen.getByRole("button", {
      name: /Seen by/,
    });

    const detailsId = button.getAttribute(
      "aria-controls"
    );

    expect(detailsId).toBeTruthy();

    expect(
      document.getElementById(detailsId)
    ).toBeInTheDocument();
  });

  test("collapses expanded receipt details", () => {
    setupGroup();

    expand();
    expand();

    expect(
      screen.queryByText("Read receipts")
    ).not.toBeInTheDocument();
  });

  test("excludes members who joined after the message", () => {
    setupGroup();

    expand();

    expect(
      screen.queryByText("Late member")
    ).not.toBeInTheDocument();
  });

  test("identifies members who have read the message", () => {
    setupGroup();

    expand();

    const john = screen
      .getByText("John")
      .closest("li");

    expect(
      within(john).getByText("Seen")
    ).toBeInTheDocument();
  });

  test("identifies members who have not read the message", () => {
    setupGroup();

    expand();

    const jane = screen
      .getByText("Jane")
      .closest("li");

    expect(
      within(jane).getByText("Not seen yet")
    ).toBeInTheDocument();
  });

  test("sorts read members before unread members", () => {
    setupGroup();

    expand();

    const rows = screen.getAllByRole("listitem");

    expect(rows[0]).toHaveTextContent("John");
    expect(rows[1]).toHaveTextContent("Jane");
  });

  test("renders zero read recipients", () => {
    setupGroup({
      groupReadCount: 0,
    });

    expect(
      screen.getByRole("button", {
        name: "Seen by 0 of 2",
      })
    ).toBeInTheDocument();
  });

  test("renders the fully read summary", () => {
    setupGroup({
      groupReadCount: 2,
    });

    expect(
      screen.getByRole("button", {
        name: "Seen by 2 of 2",
      })
    ).toBeInTheDocument();
  });

  test("hides group receipts without eligible recipients", () => {
    setupGroup({
      groupRecipientCount: 0,
    });

    expect(
      screen.queryByRole("button", {
        name: /Seen by/,
      })
    ).not.toBeInTheDocument();
  });

  test("hides group receipts for incoming messages", () => {
    setupGroup({
      isOwn: false,
    });

    expect(
      screen.queryByRole("button", {
        name: /Seen by/,
      })
    ).not.toBeInTheDocument();
  });

  test("updates expanded receipts when membership data changes", () => {
    const { update } = setupGroup();

    expand();

    update({
      groupReadCount: 2,
      receiptMembers: RECEIPT_MEMBERS.map(
        (member) => ({
          ...member,
          readTime: MESSAGE_TIME + 2000,
        })
      ),
    });

    expect(
      screen.getByRole("button", {
        name: "Seen by 2 of 2",
      })
    ).toBeInTheDocument();

    expect(
      screen.getAllByText("Seen")
    ).toHaveLength(2);

    expect(
      screen.queryByText("Not seen yet")
    ).not.toBeInTheDocument();
  });
});

/* -------------------- MENTIONS -------------------- */

describe("MessageBubble mentions", () => {
  test("highlights a mention of the current user", () => {
    setup({
      message: {
        ...MESSAGE,
        content: "Hello @john",
        mentions: [
          {
            username: "john",
            user_id: USER_ID,
          },
        ],
      },
    });

    expect(
      screen.getByText("@john")
    ).toHaveAttribute(
      "title",
      "Mentioned you"
    );
  });

  test("highlights mentions of other users", () => {
    setup({
      message: {
        ...MESSAGE,
        content: "Hello @jane",
        mentions: [
          {
            username: "jane",
            user_id: OTHER_USER,
          },
        ],
      },
    });

    expect(
      screen.getByText("@jane")
    ).toHaveAttribute(
      "title",
      "Mentioned @jane"
    );
  });

  test("does not highlight unverified mentions", () => {
    setup({
      message: {
        ...MESSAGE,
        content: "Hello @john",
        mentions: [],
      },
    });

    expect(
      screen.queryByTitle("Mentioned you")
    ).not.toBeInTheDocument();

    expect(
      screen.getByText("Hello @john")
    ).toBeInTheDocument();
  });

  test("highlights the bubble when mentioned", () => {
    setup({
      message: {
        ...MESSAGE,
        content: "@john",
        mentions: [
          {
            username: "john",
            user_id: USER_ID,
          },
        ],
      },
    });

    const mention = screen.getByText("@john");

    expect(
      mention.closest(".rounded-2xl")
    ).toHaveClass("ring-1");
  });

  test("updates highlighting when mention metadata changes", () => {
    const message = {
      ...MESSAGE,
      content: "Hello @john",
      mentions: [],
    };

    const { update } = setup({ message });

    update({
      message: {
        ...message,
        mentions: [
          {
            username: "john",
            user_id: USER_ID,
          },
        ],
      },
    });

    expect(
      screen.getByTitle("Mentioned you")
    ).toHaveTextContent("@john");
  });
});

/* -------------------- REACTIONS -------------------- */

describe("MessageBubble reactions", () => {
  const reactions = [
    {
      emoji: FIRST_REACTION,
      user_id: USER_ID,
    },
    {
      emoji: FIRST_REACTION,
      user_id: OTHER_USER,
    },
  ];

  test("renders grouped reactions", () => {
    setup({ reactions });

    expect(
      screen.getByRole("button", {
        name: `${REACTION_LABELS[FIRST_REACTION]}, 2 reactions`,
      })
    ).toBeInTheDocument();
  });

  test("marks the user's selected reaction", () => {
    setup({ reactions });

    expect(
      screen.getByRole("button", {
        name: /2 reactions/,
      })
    ).toHaveAttribute("aria-pressed", "true");
  });

  test("disables reaction badges without a handler", () => {
    setup({ reactions });

    expect(
      screen.getByRole("button", {
        name: /2 reactions/,
      })
    ).toBeDisabled();
  });

  test("toggles a reaction using the message ID", () => {
    const onToggleReaction = jest.fn();

    setup({
      reactions,
      onToggleReaction,
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: /2 reactions/,
      })
    );

    expect(
      onToggleReaction
    ).toHaveBeenCalledWith(
      MESSAGE.id,
      FIRST_REACTION
    );
  });

  test("adds reactions through the picker", () => {
    const onToggleReaction = jest.fn();

    setup({ onToggleReaction });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Add reaction",
      })
    );

    fireEvent.click(
      within(
        screen.getByRole("group", {
          name: "Choose reaction",
        })
      ).getByRole("button", {
        name: REACTION_LABELS[FIRST_REACTION],
      })
    );

    expect(
      onToggleReaction
    ).toHaveBeenCalledWith(
      MESSAGE.id,
      FIRST_REACTION
    );
  });

  test("updates reactions when props change", () => {
    const { update } = setup();

    update({ reactions });

    expect(
      screen.getByRole("button", {
        name: /2 reactions/,
      })
    ).toBeInTheDocument();

    update({ reactions: [] });

    expect(
      screen.queryByRole("button", {
        name: /2 reactions/,
      })
    ).not.toBeInTheDocument();
  });
});