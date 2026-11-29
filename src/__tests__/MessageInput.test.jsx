/** @jest-environment jsdom */
// src/__tests__/MessageInput.test.jsx

import {
  describe,
  test,
  expect,
  jest,
  beforeEach,
} from "@jest/globals";

import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from "@testing-library/react";

import "@testing-library/jest-dom";

import { create } from "zustand";

/* -------------------- MOCK STORE -------------------- */

const mockSend = jest.fn();
const mockClearReply = jest.fn();

const mockStore = create(() => ({
  sending: false,
  replyTo: null,
  send: mockSend,
  clearReply: mockClearReply,
}));

jest.doMock("@/store/useChatStore", () => ({
  __esModule: true,
  default: mockStore,
}));

/* -------------------- MOCK COMPRESSION -------------------- */

const mockCompressImage = jest.fn();

jest.doMock("@/utils/compressImage", () => ({
  compressImage: mockCompressImage,
}));

/* -------------------- MOCK PICKERS -------------------- */

jest.doMock("next/dynamic", () => ({
  __esModule: true,

  default: () =>
    function MockPicker({ onSelect, onClose }) {
      return (
        <div data-testid="picker">
          <button
            type="button"
            onClick={() => onSelect("😀")}
          >
            Select emoji
          </button>

          <button
            type="button"
            onClick={() =>
              onSelect({
                id: "gif-123",
                title: "Test GIF",
              })
            }
          >
            Select GIF
          </button>

          <button
            type="button"
            onClick={onClose}
          >
            Close picker
          </button>
        </div>
      );
    },
}));

/* -------------------- MOCK PREVIEWS -------------------- */

jest.doMock(
  "@/components/MessageReply",
  () => ({
    ReplyPreview: ({
      message,
      senderName,
      onCancel,
    }) =>
      message ? (
        <div data-testid="reply-preview">
          <span>{senderName}</span>
          <span>{message.content}</span>

          <button
            type="button"
            onClick={onCancel}
          >
            Cancel reply
          </button>
        </div>
      ) : null,
  })
);

jest.doMock(
  "@/components/extras/AttachmentPreview",
  () => ({
    __esModule: true,

    default: ({
      file,
      gif,
      sending,
      onRemove,
    }) => (
      <div data-testid="attachment-preview">
        <span>{file?.name || gif?.title}</span>

        <button
          type="button"
          disabled={sending}
          onClick={onRemove}
        >
          Remove attachment
        </button>
      </div>
    ),
  })
);

/* -------------------- IMPORT COMPONENT -------------------- */

const MessageInput =
  require("@/components/MessageInput").default;

const { MAX_MESSAGE_LENGTH } =
  require("@/constants/messages");

/* -------------------- HELPERS -------------------- */

const USER_ID = "user-123";

const MEMBERS = [
  {
    profile: {
      id: "user-john",
      username: "john",
      display_name: "John Smith",
    },
  },
  {
    profile: {
      id: "user-jane",
      username: "jane",
      display_name: "Jane Smith",
    },
  },
  {
    profile: {
      id: "user-jordan",
      username: "jordan",
      display_name: "Jordan Lee",
    },
  },
];

function setup(props = {}) {
  const onTyping = jest.fn();
  const onStopTyping = jest.fn();

  const result = render(
    <MessageInput
      userId={USER_ID}
      onTyping={onTyping}
      onStopTyping={onStopTyping}
      {...props}
    />
  );

  return {
    ...result,
    onTyping,
    onStopTyping,
    input: screen.getByLabelText("Message"),
    sendButton: screen.getByRole("button", {
      name: "Send message",
    }),
    fileInput: result.container.querySelector(
      'input[type="file"]'
    ),
  };
}

function typeMessage(input, value) {
  fireEvent.change(input, {
    target: {
      value,
      selectionStart: value.length,
      selectionEnd: value.length,
    },
  });
}

function selectRange(input, start, end = start) {
  act(() => {
    input.focus();
    input.setSelectionRange(start, end);
  });

  fireEvent.select(input);
}

function createFile(
  name = "report.pdf",
  type = "application/pdf"
) {
  return new File(["test content"], name, {
    type,
    lastModified: 123456789,
  });
}

function selectFile(input, file) {
  fireEvent.change(input, {
    target: {
      files: [file],
    },
  });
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

function setStoreState(state) {
  act(() => {
    mockStore.setState(state);
  });
}

/* -------------------- SETUP -------------------- */

beforeEach(() => {
  jest.resetAllMocks();

  mockSend.mockResolvedValue(true);

  mockCompressImage.mockImplementation(
    async (file) => file
  );

  mockClearReply.mockImplementation(() => {
    mockStore.setState({ replyTo: null });
  });

  mockStore.setState({
    sending: false,
    replyTo: null,
    send: mockSend,
    clearReply: mockClearReply,
  });
});

/* -------------------- RENDERING -------------------- */

describe("MessageInput rendering", () => {
  test("renders exactly one message input", () => {
    setup();

    expect(
      screen.getAllByLabelText("Message")
    ).toHaveLength(1);
  });

  test("renders the attachment input", () => {
    const { fileInput } = setup();

    expect(fileInput).toBeInTheDocument();
    expect(fileInput).toHaveAttribute("hidden");
  });

  test("renders the message controls", () => {
    setup();

    expect(
      screen.getByRole("button", {
        name: "Attach a file",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Choose an emoji",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Choose a GIF",
      })
    ).toBeInTheDocument();
  });

  test("disables sending for an empty message", () => {
    const { sendButton } = setup();

    expect(sendButton).toBeDisabled();
  });

  test("uses the configured maximum message length", () => {
    const { input } = setup();

    expect(input).toHaveAttribute(
      "maxlength",
      String(MAX_MESSAGE_LENGTH)
    );
  });

  test("uses the normal message placeholder", () => {
    const { input } = setup();

    expect(input).toHaveAttribute(
      "placeholder",
      "Type a message..."
    );
  });

  test("does not enable mention controls for private chats", () => {
    const { input } = setup();

    expect(input).not.toHaveAttribute(
      "role",
      "combobox"
    );
  });

  test("enables mention controls for group chats", () => {
    const { input } = setup({
      mentionMembers: MEMBERS,
    });

    expect(input).toHaveAttribute(
      "role",
      "combobox"
    );
  });
});

/* -------------------- TEXT INPUT -------------------- */

describe("MessageInput text handling", () => {
  test("updates the draft text", () => {
    const { input } = setup();

    typeMessage(input, "Hello");

    expect(input).toHaveValue("Hello");
  });

  test("enables sending for non-empty text", () => {
    const { input, sendButton } = setup();

    typeMessage(input, "Hello");

    expect(sendButton).toBeEnabled();
  });

  test("rejects whitespace-only messages", () => {
    const { input, sendButton } = setup();

    typeMessage(input, "   ");

    expect(sendButton).toBeDisabled();
  });

  test("disables sending after clearing the draft", () => {
    const { input, sendButton } = setup();

    typeMessage(input, "Hello");
    typeMessage(input, "");

    expect(sendButton).toBeDisabled();
  });

  test("notifies the typing callback", () => {
    const { input, onTyping } = setup();

    typeMessage(input, "Hello");

    expect(onTyping).toHaveBeenCalledWith(
      "Hello"
    );
  });

  test("notifies typing when clearing text", () => {
    const { input, onTyping } = setup();

    typeMessage(input, "Hello");
    typeMessage(input, "");

    expect(onTyping).toHaveBeenLastCalledWith(
      ""
    );
  });

  test("stops typing when the input loses focus", () => {
    const { input, onStopTyping } = setup();

    fireEvent.blur(input);

    expect(onStopTyping).toHaveBeenCalled();
  });
});

/* -------------------- MESSAGE SUBMISSION -------------------- */

describe("MessageInput submission", () => {
  test("sends a text message", async () => {
    const { input, sendButton } = setup();

    typeMessage(input, "Hello");
    fireEvent.click(sendButton);

    await waitFor(() => {
      expect(mockSend).toHaveBeenCalledWith(
        "Hello",
        null,
        USER_ID,
        null
      );
    });
  });

  test("trims submitted message text", async () => {
    const { input, sendButton } = setup();

    typeMessage(input, "  Hello  ");
    fireEvent.click(sendButton);

    await waitFor(() => {
      expect(mockSend).toHaveBeenCalledWith(
        "Hello",
        null,
        USER_ID,
        null
      );
    });
  });

  test("clears the draft after successful sending", async () => {
    const { input, sendButton } = setup();

    typeMessage(input, "Hello");
    fireEvent.click(sendButton);

    await waitFor(() => {
      expect(input).toHaveValue("");
    });

    expect(sendButton).toBeDisabled();
  });

  test("stops typing when sending", async () => {
    const {
      input,
      sendButton,
      onStopTyping,
    } = setup();

    typeMessage(input, "Hello");
    fireEvent.click(sendButton);

    await waitFor(() => {
      expect(onStopTyping).toHaveBeenCalled();
    });
  });

  test("preserves the draft when sending returns false", async () => {
    mockSend.mockResolvedValue(false);

    const { input, sendButton } = setup();

    typeMessage(input, "Keep this message");

    await act(async () => {
      fireEvent.click(sendButton);
    });

    expect(mockSend).toHaveBeenCalledTimes(1);

    expect(input).toHaveValue(
      "Keep this message"
    );
  });

  test("preserves the draft when sending throws", async () => {
    mockSend.mockRejectedValue(
      new Error("Network unavailable")
    );

    const { input, sendButton } = setup();

    typeMessage(input, "Keep this message");
    fireEvent.click(sendButton);

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Network unavailable");

    expect(input).toHaveValue(
      "Keep this message"
    );
  });

  test("uses a fallback message for unknown errors", async () => {
    mockSend.mockRejectedValue(null);

    const { input, sendButton } = setup();

    typeMessage(input, "Hello");
    fireEvent.click(sendButton);

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      "Unable to send message"
    );
  });

  test("allows retrying a failed message", async () => {
    mockSend
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    const { input, sendButton } = setup();

    typeMessage(input, "Retry this");

    await act(async () => {
      fireEvent.click(sendButton);
    });

    expect(input).toHaveValue("Retry this");

    fireEvent.click(sendButton);

    await waitFor(() => {
      expect(input).toHaveValue("");
    });

    expect(mockSend).toHaveBeenCalledTimes(2);
  });

  test("rejects empty form submissions", async () => {
    const { input } = setup();

    await act(async () => {
      fireEvent.submit(input.closest("form"));
    });

    expect(mockSend).not.toHaveBeenCalled();
  });

  test("prevents duplicate submissions", async () => {
    const request = deferred();

    mockSend.mockReturnValue(request.promise);

    const { input, sendButton } = setup();

    typeMessage(input, "Hello");

    fireEvent.click(sendButton);
    fireEvent.click(sendButton);
    fireEvent.submit(input.closest("form"));

    expect(mockSend).toHaveBeenCalledTimes(1);

    await act(async () => {
      request.resolve(true);
    });
  });

  test("preserves new text entered during submission", async () => {
    const request = deferred();

    mockSend.mockReturnValue(request.promise);

    const { input, sendButton } = setup();

    typeMessage(input, "First message");
    fireEvent.click(sendButton);

    typeMessage(input, "Second message");

    await act(async () => {
      request.resolve(true);
    });

    expect(input).toHaveValue(
      "Second message"
    );

    expect(mockSend).toHaveBeenCalledWith(
      "First message",
      null,
      USER_ID,
      null
    );
  });

  test("preserves edits even if the draft returns to its original value", async () => {
    const request = deferred();

    mockSend.mockReturnValue(request.promise);

    const { input, sendButton } = setup();

    typeMessage(input, "Hello");
    fireEvent.click(sendButton);

    typeMessage(input, "Edited");
    typeMessage(input, "Hello");

    await act(async () => {
      request.resolve(true);
    });

    expect(input).toHaveValue("Hello");
  });

  test("prevents submission while the store is sending", async () => {
    const { input, sendButton } = setup();

    typeMessage(input, "Hello");

    setStoreState({ sending: true });

    expect(sendButton).toBeDisabled();

    await act(async () => {
      fireEvent.submit(input.closest("form"));
    });

    expect(mockSend).not.toHaveBeenCalled();
  });
});

/* -------------------- REPLIES -------------------- */

describe("MessageInput replies", () => {
  const reply = {
    id: "message-123",
    content: "Original message",
  };

  test("renders the active reply", () => {
    setStoreState({ replyTo: reply });

    setup({
      replySenderName: "John",
    });

    expect(
      screen.getByTestId("reply-preview")
    ).toHaveTextContent("Original message");

    expect(
      screen.getByTestId("reply-preview")
    ).toHaveTextContent("John");
  });

  test("changes the placeholder when replying", () => {
    setStoreState({ replyTo: reply });

    const { input } = setup();

    expect(input).toHaveAttribute(
      "placeholder",
      "Type a reply..."
    );
  });

  test("cancels the active reply", () => {
    setStoreState({ replyTo: reply });

    setup();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Cancel reply",
      })
    );

    expect(mockClearReply).toHaveBeenCalledTimes(1);

    expect(
      screen.queryByTestId("reply-preview")
    ).not.toBeInTheDocument();
  });

  test("cancels a reply using Escape", () => {
    setStoreState({ replyTo: reply });

    const { input } = setup();

    fireEvent.keyDown(input, {
      key: "Escape",
    });

    expect(mockClearReply).toHaveBeenCalledTimes(1);
  });
});

/* -------------------- PICKERS -------------------- */

describe("MessageInput pickers", () => {
  test("opens the emoji picker", () => {
    setup();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Choose an emoji",
      })
    );

    expect(
      screen.getByTestId("picker")
    ).toBeInTheDocument();
  });

  test("closes the emoji picker when toggled again", () => {
    setup();

    const button = screen.getByRole("button", {
      name: "Choose an emoji",
    });

    fireEvent.click(button);
    fireEvent.click(button);

    expect(
      screen.queryByTestId("picker")
    ).not.toBeInTheDocument();
  });

  test("opens the GIF picker", () => {
    setup();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Choose a GIF",
      })
    );

    expect(
      screen.getByTestId("picker")
    ).toBeInTheDocument();
  });

  test("switches between pickers", () => {
    setup();

    const emojiButton = screen.getByRole(
      "button",
      { name: "Choose an emoji" }
    );

    const gifButton = screen.getByRole(
      "button",
      { name: "Choose a GIF" }
    );

    fireEvent.click(emojiButton);

    expect(emojiButton).toHaveAttribute(
      "aria-expanded",
      "true"
    );

    fireEvent.click(gifButton);

    expect(emojiButton).toHaveAttribute(
      "aria-expanded",
      "false"
    );

    expect(gifButton).toHaveAttribute(
      "aria-expanded",
      "true"
    );
  });

  test("closes the picker using its close callback", () => {
    setup();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Choose an emoji",
      })
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Close picker",
      })
    );

    expect(
      screen.queryByTestId("picker")
    ).not.toBeInTheDocument();
  });

  test("closes the picker using Escape", () => {
    const { input } = setup();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Choose an emoji",
      })
    );

    fireEvent.keyDown(input, {
      key: "Escape",
    });

    expect(
      screen.queryByTestId("picker")
    ).not.toBeInTheDocument();
  });

  test("disables picker buttons while sending", () => {
    setup();

    setStoreState({ sending: true });

    for (const name of [
      "Attach a file",
      "Choose an emoji",
      "Choose a GIF",
    ]) {
      expect(
        screen.getByRole("button", { name })
      ).toBeDisabled();
    }
  });
});

/* -------------------- EMOJIS -------------------- */

describe("MessageInput emoji insertion", () => {
  function openEmojiPicker() {
    fireEvent.click(
      screen.getByRole("button", {
        name: "Choose an emoji",
      })
    );
  }

  function selectEmoji() {
    fireEvent.click(
      screen.getByRole("button", {
        name: "Select emoji",
      })
    );
  }

  test("inserts an emoji into an empty draft", () => {
    const { input } = setup();

    openEmojiPicker();
    selectEmoji();

    expect(input).toHaveValue("😀");
  });

  test("inserts an emoji at the end", () => {
    const { input } = setup();

    typeMessage(input, "Hello");

    openEmojiPicker();
    selectEmoji();

    expect(input).toHaveValue("Hello😀");
  });

  test("inserts an emoji at the cursor", () => {
    const { input } = setup();

    typeMessage(input, "Hello");
    selectRange(input, 2);

    openEmojiPicker();
    selectEmoji();

    expect(input).toHaveValue("He😀llo");
    expect(input.selectionStart).toBe(4);
  });

  test("replaces selected text with an emoji", () => {
    const { input } = setup();

    typeMessage(input, "Hello world");
    selectRange(input, 6, 11);

    openEmojiPicker();
    selectEmoji();

    expect(input).toHaveValue("Hello 😀");
  });

  test("supports repeated emoji insertion", () => {
    const { input } = setup();

    openEmojiPicker();

    selectEmoji();
    selectEmoji();
    selectEmoji();

    expect(input).toHaveValue("😀😀😀");
  });

  test("preserves the picker after selecting an emoji", () => {
    setup();

    openEmojiPicker();
    selectEmoji();

    expect(
      screen.getByTestId("picker")
    ).toBeInTheDocument();
  });

  test("does not exceed the message length limit", () => {
    const { input } = setup();

    const text = "a".repeat(MAX_MESSAGE_LENGTH);

    typeMessage(input, text);

    openEmojiPicker();
    selectEmoji();

    expect(input).toHaveValue(text);
  });
});

/* -------------------- GIFS -------------------- */

describe("MessageInput GIF handling", () => {
  function chooseGif() {
    fireEvent.click(
      screen.getByRole("button", {
        name: "Choose a GIF",
      })
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Select GIF",
      })
    );
  }

  test("renders a selected GIF preview", () => {
    setup();

    chooseGif();

    expect(
      screen.getByTestId("attachment-preview")
    ).toHaveTextContent("Test GIF");
  });

  test("closes the picker after selecting a GIF", () => {
    setup();

    chooseGif();

    expect(
      screen.queryByTestId("picker")
    ).not.toBeInTheDocument();
  });

  test("allows sending a GIF without text", () => {
    const { sendButton } = setup();

    chooseGif();

    expect(sendButton).toBeEnabled();
  });

  test("sends the selected GIF ID", async () => {
    const { sendButton } = setup();

    chooseGif();

    fireEvent.click(sendButton);

    await waitFor(() => {
      expect(mockSend).toHaveBeenCalledWith(
        "",
        null,
        USER_ID,
        "gif-123"
      );
    });
  });

  test("sends a GIF with a caption", async () => {
    const { input, sendButton } = setup();

    chooseGif();

    typeMessage(input, "Funny GIF");
    fireEvent.click(sendButton);

    await waitFor(() => {
      expect(mockSend).toHaveBeenCalledWith(
        "Funny GIF",
        null,
        USER_ID,
        "gif-123"
      );
    });
  });

  test("removes a GIF", () => {
    const { sendButton } = setup();

    chooseGif();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Remove attachment",
      })
    );

    expect(
      screen.queryByTestId("attachment-preview")
    ).not.toBeInTheDocument();

    expect(sendButton).toBeDisabled();
  });

  test("clears a GIF after successful submission", async () => {
    const { sendButton } = setup();

    chooseGif();
    fireEvent.click(sendButton);

    await waitFor(() => {
      expect(
        screen.queryByTestId("attachment-preview")
      ).not.toBeInTheDocument();
    });
  });

  test("preserves a GIF after failed submission", async () => {
    mockSend.mockResolvedValue(false);

    const { sendButton } = setup();

    chooseGif();

    await act(async () => {
      fireEvent.click(sendButton);
    });

    expect(
      screen.getByTestId("attachment-preview")
    ).toHaveTextContent("Test GIF");
  });
});

/* -------------------- ATTACHMENTS -------------------- */

describe("MessageInput attachments", () => {
  test("opens the native file selector", () => {
    const { fileInput } = setup();

    const click = jest
      .spyOn(fileInput, "click")
      .mockImplementation(() => {});

    try {
      fireEvent.click(
        screen.getByRole("button", {
          name: "Attach a file",
        })
      );

      expect(click).toHaveBeenCalledTimes(1);
    } finally {
      click.mockRestore();
    }
  });

  test("selects a document", async () => {
    const { fileInput } = setup();

    selectFile(fileInput, createFile());

    expect(
      await screen.findByTestId(
        "attachment-preview"
      )
    ).toHaveTextContent("report.pdf");
  });

  test("does not compress documents", async () => {
    const { fileInput } = setup();

    selectFile(fileInput, createFile());

    await screen.findByTestId(
      "attachment-preview"
    );

    expect(mockCompressImage).not.toHaveBeenCalled();
  });

  test("compresses selected images", async () => {
    const { fileInput } = setup();

    const image = createFile(
      "photo.jpg",
      "image/jpeg"
    );

    selectFile(fileInput, image);

    await waitFor(() => {
      expect(mockCompressImage).toHaveBeenCalledWith(
        image
      );
    });

    expect(
      await screen.findByTestId(
        "attachment-preview"
      )
    ).toHaveTextContent("photo.jpg");
  });

  test("uses the compressed image result", async () => {
    const { fileInput } = setup();

    const original = createFile(
      "photo.jpg",
      "image/jpeg"
    );

    const compressed = createFile(
      "photo.webp",
      "image/webp"
    );

    mockCompressImage.mockResolvedValue(
      compressed
    );

    selectFile(fileInput, original);

    expect(
      await screen.findByTestId(
        "attachment-preview"
      )
    ).toHaveTextContent("photo.webp");
  });

  test("displays errors for unsupported files", async () => {
    const { fileInput } = setup();

    selectFile(
      fileInput,
      createFile(
        "program.exe",
        "application/octet-stream"
      )
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      "Unsupported file format"
    );
  });

  test("displays image compression errors", async () => {
    mockCompressImage.mockRejectedValue(
      new Error("Compression failed")
    );

    const { fileInput } = setup();

    selectFile(
      fileInput,
      createFile("photo.jpg", "image/jpeg")
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Compression failed");
  });

  test("clears previous errors after selecting a valid file", async () => {
    const { fileInput } = setup();

    selectFile(
      fileInput,
      createFile("program.exe")
    );

    await screen.findByRole("alert");

    selectFile(fileInput, createFile());

    await screen.findByTestId(
      "attachment-preview"
    );

    expect(
      screen.queryByRole("alert")
    ).not.toBeInTheDocument();
  });

  test("changes the placeholder to a caption", async () => {
    const { input, fileInput } = setup();

    selectFile(fileInput, createFile());

    await screen.findByTestId(
      "attachment-preview"
    );

    expect(input).toHaveAttribute(
      "placeholder",
      "Add a caption..."
    );
  });

  test("sends a file without text", async () => {
    const { fileInput, sendButton } = setup();

    const file = createFile();

    selectFile(fileInput, file);

    await screen.findByTestId(
      "attachment-preview"
    );

    fireEvent.click(sendButton);

    await waitFor(() => {
      expect(mockSend).toHaveBeenCalledWith(
        "",
        file,
        USER_ID,
        null
      );
    });
  });

  test("sends a file with a caption", async () => {
    const {
      input,
      fileInput,
      sendButton,
    } = setup();

    const file = createFile();

    selectFile(fileInput, file);

    await screen.findByTestId(
      "attachment-preview"
    );

    typeMessage(input, "My report");

    fireEvent.click(sendButton);

    await waitFor(() => {
      expect(mockSend).toHaveBeenCalledWith(
        "My report",
        file,
        USER_ID,
        null
      );
    });
  });

  test("removes an attachment", async () => {
    const { fileInput, sendButton } = setup();

    selectFile(fileInput, createFile());

    await screen.findByTestId(
      "attachment-preview"
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Remove attachment",
      })
    );

    expect(
      screen.queryByTestId("attachment-preview")
    ).not.toBeInTheDocument();

    expect(sendButton).toBeDisabled();
  });

  test("removes an attachment using Escape", async () => {
    const { input, fileInput } = setup();

    selectFile(fileInput, createFile());

    await screen.findByTestId(
      "attachment-preview"
    );

    fireEvent.keyDown(input, {
      key: "Escape",
    });

    expect(
      screen.queryByTestId("attachment-preview")
    ).not.toBeInTheDocument();
  });

  test("replaces an existing attachment", async () => {
    const { fileInput } = setup();

    selectFile(
      fileInput,
      createFile("first.pdf")
    );

    await screen.findByText("first.pdf");

    selectFile(
      fileInput,
      createFile("second.pdf")
    );

    await screen.findByText("second.pdf");

    expect(
      screen.queryByText("first.pdf")
    ).not.toBeInTheDocument();
  });

  test("replaces a file with a GIF", async () => {
    const { fileInput } = setup();

    selectFile(fileInput, createFile());

    await screen.findByText("report.pdf");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Choose a GIF",
      })
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Select GIF",
      })
    );

    expect(
      screen.getByTestId("attachment-preview")
    ).toHaveTextContent("Test GIF");

    expect(
      screen.queryByText("report.pdf")
    ).not.toBeInTheDocument();
  });

  test("replaces a GIF with a file", async () => {
    const { fileInput } = setup();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Choose a GIF",
      })
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Select GIF",
      })
    );

    selectFile(fileInput, createFile());

    await screen.findByText("report.pdf");

    expect(
      screen.queryByText("Test GIF")
    ).not.toBeInTheDocument();
  });

  test("preserves attachments after failed submission", async () => {
    mockSend.mockResolvedValue(false);

    const { fileInput, sendButton } = setup();

    selectFile(fileInput, createFile());

    await screen.findByTestId(
      "attachment-preview"
    );

    await act(async () => {
      fireEvent.click(sendButton);
    });

    expect(
      screen.getByTestId("attachment-preview")
    ).toHaveTextContent("report.pdf");
  });

  test("clears attachments after successful submission", async () => {
    const { fileInput, sendButton } = setup();

    selectFile(fileInput, createFile());

    await screen.findByTestId(
      "attachment-preview"
    );

    fireEvent.click(sendButton);

    await waitFor(() => {
      expect(
        screen.queryByTestId("attachment-preview")
      ).not.toBeInTheDocument();
    });
  });
});

/* -------------------- ASYNCHRONOUS PROCESSING -------------------- */

describe("MessageInput asynchronous file processing", () => {
  test("disables sending during image compression", async () => {
    const request = deferred();

    mockCompressImage.mockReturnValue(
      request.promise
    );

    const {
      input,
      fileInput,
      sendButton,
    } = setup();

    typeMessage(input, "Caption");

    selectFile(
      fileInput,
      createFile("photo.jpg", "image/jpeg")
    );

    expect(sendButton).toBeDisabled();

    await waitFor(() => {
      expect(mockCompressImage).toHaveBeenCalled();
    });

    await act(async () => {
      request.resolve(
        createFile("photo.webp", "image/webp")
      );
    });

    expect(sendButton).toBeEnabled();
  });

  test("disables picker buttons during compression", async () => {
    const request = deferred();

    mockCompressImage.mockReturnValue(
      request.promise
    );

    const { fileInput } = setup();

    selectFile(
      fileInput,
      createFile("photo.jpg", "image/jpeg")
    );

    for (const name of [
      "Attach a file",
      "Choose an emoji",
      "Choose a GIF",
    ]) {
      expect(
        screen.getByRole("button", { name })
      ).toBeDisabled();
    }

    await act(async () => {
      request.resolve(
        createFile("photo.webp", "image/webp")
      );
    });
  });

  test("ignores compression results after cancellation", async () => {
    const request = deferred();

    mockCompressImage.mockReturnValue(
      request.promise
    );

    const {
      input,
      fileInput,
    } = setup();

    selectFile(
      fileInput,
      createFile("photo.jpg", "image/jpeg")
    );

    await waitFor(() => {
      expect(mockCompressImage).toHaveBeenCalled();
    });

    fireEvent.keyDown(input, {
      key: "Escape",
    });

    await act(async () => {
      request.resolve(
        createFile("photo.webp", "image/webp")
      );
    });

    expect(
      screen.queryByTestId("attachment-preview")
    ).not.toBeInTheDocument();
  });

  test("ignores compression errors after cancellation", async () => {
    const request = deferred();

    mockCompressImage.mockReturnValue(
      request.promise
    );

    const { input, fileInput } = setup();

    selectFile(
      fileInput,
      createFile("photo.jpg", "image/jpeg")
    );

    await waitFor(() => {
      expect(mockCompressImage).toHaveBeenCalled();
    });

    fireEvent.keyDown(input, {
      key: "Escape",
    });

    await act(async () => {
      request.reject(
        new Error("Outdated compression error")
      );
    });

    expect(
      screen.queryByRole("alert")
    ).not.toBeInTheDocument();
  });

  test("ignores an old image result after selecting a new file", async () => {
    const request = deferred();

    mockCompressImage.mockReturnValue(
      request.promise
    );

    const { input, fileInput } = setup();

    selectFile(
      fileInput,
      createFile("old.jpg", "image/jpeg")
    );

    await waitFor(() => {
      expect(mockCompressImage).toHaveBeenCalled();
    });

    fireEvent.keyDown(input, {
      key: "Escape",
    });

    selectFile(
      fileInput,
      createFile("new.pdf")
    );

    await screen.findByText("new.pdf");

    await act(async () => {
      request.resolve(
        createFile("old.webp", "image/webp")
      );
    });

    expect(
      screen.getByTestId("attachment-preview")
    ).toHaveTextContent("new.pdf");

    expect(
      screen.queryByText("old.webp")
    ).not.toBeInTheDocument();
  });

  test("ignores pending compression after unmounting", async () => {
    const request = deferred();

    mockCompressImage.mockReturnValue(
      request.promise
    );

    const { fileInput, unmount } = setup();

    selectFile(
      fileInput,
      createFile("photo.jpg", "image/jpeg")
    );

    await waitFor(() => {
      expect(mockCompressImage).toHaveBeenCalled();
    });

    unmount();

    await act(async () => {
      request.resolve(
        createFile("photo.webp", "image/webp")
      );
    });

    expect(mockSend).not.toHaveBeenCalled();
  });
});

/* -------------------- MENTIONS -------------------- */

describe("MessageInput mentions", () => {
  function setupGroup() {
    return setup({
      mentionMembers: MEMBERS,
    });
  }

  test("does not show mentions in private conversations", () => {
    const { input } = setup();

    typeMessage(input, "@jo");

    expect(
      screen.queryByRole("listbox")
    ).not.toBeInTheDocument();
  });

  test("shows group members after typing @", () => {
    const { input } = setupGroup();

    typeMessage(input, "@");

    expect(
      screen.getByRole("listbox")
    ).toBeInTheDocument();

    expect(
      screen.getAllByRole("option")
    ).toHaveLength(3);
  });

  test("filters mention suggestions", () => {
    const { input } = setupGroup();

    typeMessage(input, "@jo");

    expect(
      screen.getAllByRole("option")
    ).toHaveLength(2);

    expect(
      screen.getByRole("option", {
        name: /John Smith/,
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("option", {
        name: /Jordan Lee/,
      })
    ).toBeInTheDocument();
  });

  test("hides suggestions when nothing matches", () => {
    const { input } = setupGroup();

    typeMessage(input, "@unknown");

    expect(
      screen.queryByRole("listbox")
    ).not.toBeInTheDocument();
  });

  test("selects the first suggestion by default", () => {
    const { input } = setupGroup();

    typeMessage(input, "@jo");

    expect(
      screen.getAllByRole("option")[0]
    ).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });

  test("navigates suggestions using ArrowDown", () => {
    const { input } = setupGroup();

    typeMessage(input, "@jo");

    fireEvent.keyDown(input, {
      key: "ArrowDown",
    });

    expect(
      screen.getAllByRole("option")[1]
    ).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });

  test("wraps to the final suggestion using ArrowUp", () => {
    const { input } = setupGroup();

    typeMessage(input, "@jo");

    fireEvent.keyDown(input, {
      key: "ArrowUp",
    });

    expect(
      screen.getAllByRole("option")[1]
    ).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });

  test("wraps to the first suggestion using ArrowDown", () => {
    const { input } = setupGroup();

    typeMessage(input, "@jo");

    fireEvent.keyDown(input, {
      key: "ArrowDown",
    });

    fireEvent.keyDown(input, {
      key: "ArrowDown",
    });

    expect(
      screen.getAllByRole("option")[0]
    ).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });

  test("inserts a mention using Enter", () => {
    const { input } = setupGroup();

    typeMessage(input, "@jo");

    fireEvent.keyDown(input, {
      key: "Enter",
    });

    expect(input).toHaveValue("@john ");

    expect(mockSend).not.toHaveBeenCalled();
  });

  test("inserts the highlighted suggestion", () => {
    const { input } = setupGroup();

    typeMessage(input, "@jo");

    fireEvent.keyDown(input, {
      key: "ArrowDown",
    });

    fireEvent.keyDown(input, {
      key: "Enter",
    });

    expect(input).toHaveValue("@jordan ");
  });

  test("inserts a mention using the mouse", () => {
    const { input } = setupGroup();

    typeMessage(input, "@ja");

    fireEvent.click(
      screen.getByRole("option", {
        name: /Jane Smith/,
      })
    );

    expect(input).toHaveValue("@jane ");
  });

  test("highlights suggestions using pointer movement", () => {
    const { input } = setupGroup();

    typeMessage(input, "@jo");

    const jordan = screen.getByRole(
      "option",
      { name: /Jordan Lee/ }
    );

    fireEvent.pointerMove(jordan);

    expect(jordan).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });

  test("preserves surrounding message text", () => {
    const { input } = setupGroup();

    typeMessage(input, "Hello @jo");

    fireEvent.keyDown(input, {
      key: "Enter",
    });

    expect(input).toHaveValue(
      "Hello @john "
    );
  });

  test("replaces an existing username in the middle of a message", () => {
    const { input } = setupGroup();

    typeMessage(input, "Hey @john there");

    selectRange(input, 7);

    fireEvent.keyDown(input, {
      key: "ArrowDown",
    });

    fireEvent.keyDown(input, {
      key: "Enter",
    });

    expect(input).toHaveValue(
      "Hey @jordan there"
    );
  });

  test("closes suggestions after inserting a mention", () => {
    const { input } = setupGroup();

    typeMessage(input, "@jo");

    fireEvent.keyDown(input, {
      key: "Enter",
    });

    expect(
      screen.queryByRole("listbox")
    ).not.toBeInTheDocument();
  });

  test("dismisses suggestions using Escape", () => {
    const { input } = setupGroup();

    typeMessage(input, "@jo");

    fireEvent.keyDown(input, {
      key: "Escape",
    });

    expect(
      screen.queryByRole("listbox")
    ).not.toBeInTheDocument();

    expect(input).toHaveValue("@jo");
  });

  test("dismisses suggestions on blur", () => {
    const { input } = setupGroup();

    typeMessage(input, "@jo");

    fireEvent.blur(input);

    expect(
      screen.queryByRole("listbox")
    ).not.toBeInTheDocument();
  });

  test("dismisses suggestions when opening a picker", () => {
    const { input } = setupGroup();

    typeMessage(input, "@jo");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Choose an emoji",
      })
    );

    expect(
      screen.queryByRole("listbox")
    ).not.toBeInTheDocument();
  });

  test("preserves the highlighted index for an unchanged query", () => {
    const { input } = setupGroup();

    typeMessage(input, "@jo");

    fireEvent.keyDown(input, {
      key: "ArrowDown",
    });

    selectRange(input, 3);

    expect(
      screen.getAllByRole("option")[1]
    ).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });

  test("resets the highlighted index when the query changes", () => {
    const { input } = setupGroup();

    typeMessage(input, "@jo");

    fireEvent.keyDown(input, {
      key: "ArrowDown",
    });

    typeMessage(input, "@j");

    expect(
      screen.getAllByRole("option")[0]
    ).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });

  test("clears suggestions after successful submission", async () => {
    const { input, sendButton } = setupGroup();

    typeMessage(input, "@jo");

    fireEvent.click(sendButton);

    await waitFor(() => {
      expect(input).toHaveValue("");
    });

    expect(
      screen.queryByRole("listbox")
    ).not.toBeInTheDocument();
  });

  test("does not select mentions during IME composition", () => {
    const { input } = setupGroup();

    typeMessage(input, "@jo");

    fireEvent.keyDown(input, {
      key: "Enter",
      isComposing: true,
    });

    expect(input).toHaveValue("@jo");
  });
});