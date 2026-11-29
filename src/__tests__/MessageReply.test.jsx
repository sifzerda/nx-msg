/** @jest-environment jsdom */
// src/__tests__/MessageReply.test.jsx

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
} from "@testing-library/react";

import "@testing-library/jest-dom";

import {
  ReplyPreview,
  QuotedMessage,
} from "@/components/MessageReply";

const MESSAGE = {
  id: "message-1",
  content: "Original message",
};

/* -------------------- COMPOSER REPLY -------------------- */

describe("ReplyPreview", () => {
  test("renders nothing without a message", () => {
    const { container } = render(
      <ReplyPreview />
    );

    expect(container).toBeEmptyDOMElement();
  });

  test("renders the sender name", () => {
    render(
      <ReplyPreview
        message={MESSAGE}
        senderName="John"
      />
    );

    expect(
      screen.getByText("Replying to John")
    ).toBeInTheDocument();
  });

  test("renders the original message", () => {
    render(
      <ReplyPreview message={MESSAGE} />
    );

    expect(
      screen.getByText("Original message")
    ).toBeInTheDocument();
  });

  test("uses a fallback sender name", () => {
    render(
      <ReplyPreview message={MESSAGE} />
    );

    expect(
      screen.getByText("Replying to Member")
    ).toBeInTheDocument();
  });

  test("cancels the reply", () => {
    const onCancel = jest.fn();

    render(
      <ReplyPreview
        message={MESSAGE}
        onCancel={onCancel}
      />
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Cancel reply",
      })
    );

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  test.each([
    [
      { content: "", gif_id: "gif-1" },
      "GIF",
    ],
    [
      {
        content: "",
        attachment_type: "image",
      },
      "Photo",
    ],
    [
      {
        content: "",
        attachment_type: "file",
        attachment_name: "report.pdf",
      },
      "report.pdf",
    ],
    [
      {
        content: "Holiday",
        attachment_type: "image",
      },
      "Photo: Holiday",
    ],
    [
      {
        content: "Funny",
        gif_id: "gif-1",
      },
      "GIF: Funny",
    ],
  ])("formats media previews: %p", (message, expected) => {
    render(
      <ReplyPreview message={message} />
    );

    expect(
      screen.getByText(expected)
    ).toBeInTheDocument();
  });

  test("updates when the reply changes", () => {
    const { rerender } = render(
      <ReplyPreview
        message={MESSAGE}
        senderName="John"
      />
    );

    rerender(
      <ReplyPreview
        message={{
          id: "message-2",
          content: "New reply",
        }}
        senderName="Jane"
      />
    );

    expect(
      screen.getByText("Replying to Jane")
    ).toBeInTheDocument();

    expect(
      screen.getByText("New reply")
    ).toBeInTheDocument();

    expect(
      screen.queryByText("Original message")
    ).not.toBeInTheDocument();
  });
});

/* -------------------- QUOTED MESSAGE -------------------- */

describe("QuotedMessage", () => {
  test("renders the original sender and content", () => {
    render(
      <QuotedMessage
        message={MESSAGE}
        senderName="John"
      />
    );

    expect(
      screen.getByText("John")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Original message")
    ).toBeInTheDocument();
  });

  test("uses a fallback sender name", () => {
    render(
      <QuotedMessage message={MESSAGE} />
    );

    expect(
      screen.getByText("Member")
    ).toBeInTheDocument();
  });

  test("handles unavailable original messages", () => {
    render(
      <QuotedMessage message={null} />
    );

    expect(
      screen.getByText("Original message")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Message unavailable")
    ).toBeInTheDocument();
  });

  test("disables navigation for unavailable messages", () => {
    const onClick = jest.fn();

    render(
      <QuotedMessage
        message={null}
        onClick={onClick}
      />
    );

    const button = screen.getByRole("button");

    expect(button).toBeDisabled();

    fireEvent.click(button);

    expect(onClick).not.toHaveBeenCalled();
  });

  test("disables navigation without a handler", () => {
    render(
      <QuotedMessage message={MESSAGE} />
    );

    expect(
      screen.getByRole("button")
    ).toBeDisabled();
  });

  test("navigates to the original message", () => {
    const onClick = jest.fn();

    render(
      <QuotedMessage
        message={MESSAGE}
        onClick={onClick}
      />
    );

    const button = screen.getByRole("button");

    expect(button).toBeEnabled();

    fireEvent.click(button);

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test("uses outgoing message styling", () => {
    render(
      <QuotedMessage
        message={MESSAGE}
        isOwn
      />
    );

    expect(
      screen.getByRole("button")
    ).toHaveClass("border-blue-300");
  });

  test("uses incoming message styling", () => {
    render(
      <QuotedMessage
        message={MESSAGE}
        isOwn={false}
      />
    );

    expect(
      screen.getByRole("button")
    ).toHaveClass("border-blue-500");
  });

  test.each([
    [
      { content: "", gif_id: "gif-1" },
      "GIF",
    ],
    [
      {
        content: "",
        attachment_type: "image",
      },
      "Photo",
    ],
    [
      {
        content: "",
        attachment_type: "file",
      },
      "Attachment",
    ],
  ])("formats quoted media: %p", (message, expected) => {
    render(
      <QuotedMessage message={message} />
    );

    expect(
      screen.getByText(expected)
    ).toBeInTheDocument();
  });
});