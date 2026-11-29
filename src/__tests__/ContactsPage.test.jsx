/** @jest-environment jsdom */
// src/__tests__/ContactsPage.test.jsx

import {
  describe,
  test,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";

import {
  render,
  screen,
  fireEvent,
  act,
  cleanup,
} from "@testing-library/react";

import "@testing-library/jest-dom";

/* -------------------- MOCKS -------------------- */

const mockPush = jest.fn();
const mockSearchUsers = jest.fn();
const mockGetContacts = jest.fn();
const mockAddContact = jest.fn();
const mockRemoveContact = jest.fn();
const mockStartChat = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: function MockLink({ children, href, ...props }) {
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  },
}));

jest.mock("@/lib/contacts", () => ({
  searchUsers: (...args) => mockSearchUsers(...args),
  getContacts: (...args) => mockGetContacts(...args),
  addContact: (...args) => mockAddContact(...args),
  removeContact: (...args) => mockRemoveContact(...args),

  normalizeSearch(query) {
    if (typeof query !== "string") return "";

    return query
      .trim()
      .slice(0, 100)
      .replace(/[%_,()."\\]/g, "")
      .trim();
  },
}));

jest.mock("@/lib/messages", () => ({
  startChat: (...args) => mockStartChat(...args),
}));

const ContactsPage =
  require("@/components/ContactsPage").default;

const useContactStore =
  require("@/store/useContactStore").default;

/* -------------------- TEST DATA -------------------- */

const JOHN = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "john",
  display_name: "John Smith",
  avatar_url: null,
};

const JANE = {
  id: "22222222-2222-4222-8222-222222222222",
  username: "jane",
  display_name: "Jane Smith",
  avatar_url: null,
};

const CONVERSATION_ID =
  "33333333-3333-4333-8333-333333333333";

/* -------------------- HELPERS -------------------- */

function deferred() {
  let resolve;
  let reject;

  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

async function renderPage(contacts = []) {
  mockGetContacts.mockResolvedValue(contacts);

  let result;

  await act(async () => {
    result = render(<ContactsPage />);
  });

  return result;
}

function changeSearch(value) {
  fireEvent.change(
    screen.getByRole("searchbox", {
      name: "Search users",
    }),
    {
      target: { value },
    }
  );
}

async function advanceTime(milliseconds = 300) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(milliseconds);
  });
}

async function searchFor(query) {
  changeSearch(query);
  await advanceTime();
}

function getAction(action, user) {
  return screen.getByRole("button", {
    name: `${action} ${user.display_name}`,
  });
}

async function clickAction(action, user) {
  await act(async () => {
    fireEvent.click(getAction(action, user));
  });
}

/* -------------------- SETUP -------------------- */

beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers();

  jest.setSystemTime(
    new Date("2026-11-28T12:00:00Z")
  );

  useContactStore.getState().reset();

  mockGetContacts.mockResolvedValue([]);
  mockSearchUsers.mockResolvedValue([]);
  mockAddContact.mockResolvedValue(undefined);
  mockRemoveContact.mockResolvedValue(undefined);
  mockStartChat.mockResolvedValue(CONVERSATION_ID);
});

afterEach(() => {
  cleanup();

  useContactStore.getState().reset();

  jest.clearAllTimers();
  jest.useRealTimers();
});

/* -------------------- INITIAL RENDERING -------------------- */

describe("ContactsPage rendering", () => {
  test("renders the contacts page heading", async () => {
    await renderPage();

    expect(
      screen.getByRole("heading", {
        name: "Contacts",
        level: 1,
      })
    ).toBeInTheDocument();
  });

  test("renders the user search input", async () => {
    await renderPage();

    expect(
      screen.getByRole("searchbox", {
        name: "Search users",
      })
    ).toBeInTheDocument();
  });

  test("provides a link back to messages", async () => {
    await renderPage();

    expect(
      screen.getByRole("link", {
        name: "Back to messages",
      })
    ).toHaveAttribute("href", "/messages");
  });

  test("fetches contacts on mount", async () => {
    await renderPage();

    expect(mockGetContacts).toHaveBeenCalledTimes(1);
  });

  test("renders existing contacts", async () => {
    await renderPage([JOHN, JANE]);

    expect(
      screen.getByText(JOHN.display_name)
    ).toBeInTheDocument();

    expect(
      screen.getByText(JANE.display_name)
    ).toBeInTheDocument();
  });

  test("displays usernames", async () => {
    await renderPage([JOHN]);

    expect(
      screen.getByText("@john")
    ).toBeInTheDocument();
  });

  test("displays the empty contact list", async () => {
    await renderPage();

    expect(
      screen.getByText(
        "You haven't added any contacts yet."
      )
    ).toBeInTheDocument();
  });

  test("displays loading while contacts are fetched", async () => {
    const request = deferred();

    mockGetContacts.mockReturnValue(request.promise);

    render(<ContactsPage />);

    expect(
      screen.getByText("Loading contacts...")
    ).toBeInTheDocument();

    await act(async () => {
      request.resolve([JOHN]);
    });

    expect(
      screen.queryByText("Loading contacts...")
    ).not.toBeInTheDocument();

    expect(
      screen.getByText(JOHN.display_name)
    ).toBeInTheDocument();
  });

  test("displays contact fetch errors", async () => {
    mockGetContacts.mockRejectedValue(
      new Error("Unable to load contacts")
    );

    await act(async () => {
      render(<ContactsPage />);
    });

    expect(
      screen.getByText("Unable to load contacts")
    ).toBeInTheDocument();
  });
});

/* -------------------- SEARCH DEBOUNCING -------------------- */

describe("user search debouncing", () => {
  test("does not search on initial render", async () => {
    await renderPage();
    await advanceTime(1000);

    expect(mockSearchUsers).not.toHaveBeenCalled();
  });

  test("does not search for a single character", async () => {
    await renderPage();

    await searchFor("j");

    expect(mockSearchUsers).not.toHaveBeenCalled();
  });

  test("does not search whitespace", async () => {
    await renderPage();

    await searchFor("   ");

    expect(mockSearchUsers).not.toHaveBeenCalled();
  });

  test("waits 300 milliseconds before searching", async () => {
    await renderPage();

    changeSearch("john");

    await advanceTime(299);

    expect(mockSearchUsers).not.toHaveBeenCalled();

    await advanceTime(1);

    expect(mockSearchUsers).toHaveBeenCalledTimes(1);

    expect(mockSearchUsers).toHaveBeenCalledWith(
      "john",
      expect.objectContaining({
        signal: expect.anything(),
      })
    );
  });

  test("restarts the debounce when typing continues", async () => {
    await renderPage();

    changeSearch("jo");
    await advanceTime(100);

    changeSearch("joh");
    await advanceTime(100);

    changeSearch("john");
    await advanceTime(299);

    expect(mockSearchUsers).not.toHaveBeenCalled();

    await advanceTime(1);

    expect(mockSearchUsers).toHaveBeenCalledTimes(1);

    expect(mockSearchUsers.mock.calls[0][0]).toBe("john");
  });

  test("cancels pending debounce when input is cleared", async () => {
    await renderPage();

    changeSearch("john");

    await advanceTime(100);

    changeSearch("");

    await advanceTime(1000);

    expect(mockSearchUsers).not.toHaveBeenCalled();
  });

  test("normalizes search queries", async () => {
    await renderPage();

    await searchFor("  jo%hn  ");

    expect(mockSearchUsers.mock.calls[0][0]).toBe("john");
  });

  test("does not search when normalized query is too short", async () => {
    await renderPage();

    await searchFor("j%");

    expect(mockSearchUsers).not.toHaveBeenCalled();
  });
});

/* -------------------- SEARCH RESULTS -------------------- */

describe("user search results", () => {
  test("displays searching status", async () => {
    await renderPage();

    changeSearch("john");

    expect(
      screen.getByText("Searching...")
    ).toBeInTheDocument();
  });

  test("displays matching users", async () => {
    await renderPage();

    mockSearchUsers.mockResolvedValue([JOHN]);

    await searchFor("john");

    expect(
      screen.getByText(JOHN.display_name)
    ).toBeInTheDocument();

    expect(
      getAction("Add", JOHN)
    ).toBeInTheDocument();
  });

  test("displays multiple matching users", async () => {
    await renderPage();

    mockSearchUsers.mockResolvedValue([JOHN, JANE]);

    await searchFor("smith");

    expect(
      screen.getByText(JOHN.display_name)
    ).toBeInTheDocument();

    expect(
      screen.getByText(JANE.display_name)
    ).toBeInTheDocument();
  });

  test("displays empty search results", async () => {
    await renderPage();

    await searchFor("unknown");

    expect(
      screen.getByText("No users found.")
    ).toBeInTheDocument();
  });

  test("displays search errors", async () => {
    await renderPage();

    mockSearchUsers.mockRejectedValue(
      new Error("Search unavailable")
    );

    await searchFor("john");

    expect(
      screen.getByText("Search unavailable")
    ).toBeInTheDocument();
  });

  test("clears search results when input is cleared", async () => {
    await renderPage();

    mockSearchUsers.mockResolvedValue([JOHN]);

    await searchFor("john");

    changeSearch("");

    expect(
      screen.queryByText(JOHN.display_name)
    ).not.toBeInTheDocument();
  });

  test("clears previous errors when query changes", async () => {
    await renderPage();

    mockSearchUsers.mockRejectedValueOnce(
      new Error("Search failed")
    );

    await searchFor("john");

    changeSearch("jane");

    expect(
      screen.queryByText("Search failed")
    ).not.toBeInTheDocument();
  });

  test("recovers after a failed search", async () => {
    await renderPage();

    mockSearchUsers
      .mockRejectedValueOnce(new Error("Search failed"))
      .mockResolvedValueOnce([JANE]);

    await searchFor("john");
    await searchFor("jane");

    expect(
      screen.getByText(JANE.display_name)
    ).toBeInTheDocument();

    expect(
      screen.queryByText("Search failed")
    ).not.toBeInTheDocument();
  });
});

/* -------------------- SEARCH CACHING -------------------- */

describe("user search caching", () => {
  test("reuses cached results without another request", async () => {
    await renderPage();

    mockSearchUsers.mockResolvedValue([JOHN]);

    await searchFor("john");

    changeSearch("");
    changeSearch("john");

    await advanceTime();

    expect(mockSearchUsers).toHaveBeenCalledTimes(1);

    expect(
      screen.getByText(JOHN.display_name)
    ).toBeInTheDocument();
  });

  test("displays cached results immediately", async () => {
    await renderPage();

    mockSearchUsers.mockResolvedValue([JOHN]);

    await searchFor("john");

    changeSearch("");
    changeSearch("john");

    expect(
      screen.getByText(JOHN.display_name)
    ).toBeInTheDocument();

    expect(
      screen.queryByText("Searching...")
    ).not.toBeInTheDocument();
  });

  test("reuses equivalent normalized queries", async () => {
    await renderPage();

    mockSearchUsers.mockResolvedValue([JOHN]);

    await searchFor("john");

    changeSearch("");
    changeSearch("  jo%hn  ");

    await advanceTime();

    expect(mockSearchUsers).toHaveBeenCalledTimes(1);
  });

  test("caches empty search results", async () => {
    await renderPage();

    await searchFor("unknown");

    changeSearch("");

    await searchFor("unknown");

    expect(mockSearchUsers).toHaveBeenCalledTimes(1);

    expect(
      screen.getByText("No users found.")
    ).toBeInTheDocument();
  });

  test("does not cache failed searches", async () => {
    await renderPage();

    mockSearchUsers
      .mockRejectedValueOnce(new Error("Failed"))
      .mockResolvedValueOnce([JOHN]);

    await searchFor("john");

    changeSearch("");

    await searchFor("john");

    expect(mockSearchUsers).toHaveBeenCalledTimes(2);

    expect(
      screen.getByText(JOHN.display_name)
    ).toBeInTheDocument();
  });

  test("refreshes expired cache entries", async () => {
    await renderPage();

    mockSearchUsers.mockResolvedValue([JOHN]);

    await searchFor("john");

    changeSearch("");

    await advanceTime(60_000);

    await searchFor("john");

    expect(mockSearchUsers).toHaveBeenCalledTimes(2);
  });

  test("limits the search cache to 20 entries", async () => {
    await renderPage();

    for (let index = 0; index < 21; index++) {
      await searchFor(`query-${index}`);
    }

    expect(mockSearchUsers).toHaveBeenCalledTimes(21);

    await searchFor("query-0");

    expect(mockSearchUsers).toHaveBeenCalledTimes(22);
  });
});

/* -------------------- SEARCH CANCELLATION -------------------- */

describe("search cancellation", () => {
  test("aborts obsolete in-flight searches", async () => {
    await renderPage();

    const request = deferred();

    mockSearchUsers.mockReturnValueOnce(request.promise);

    await searchFor("john");

    const { signal } = mockSearchUsers.mock.calls[0][1];

    expect(signal.aborted).toBe(false);

    changeSearch("jane");

    expect(signal.aborted).toBe(true);

    await act(async () => {
      request.resolve([JOHN]);
    });
  });

  test("ignores stale search responses", async () => {
    await renderPage();

    const first = deferred();
    const second = deferred();

    mockSearchUsers
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    await searchFor("john");
    await searchFor("jane");

    await act(async () => {
      second.resolve([JANE]);
    });

    await act(async () => {
      first.resolve([JOHN]);
    });

    expect(
      screen.getByText(JANE.display_name)
    ).toBeInTheDocument();

    expect(
      screen.queryByText(JOHN.display_name)
    ).not.toBeInTheDocument();
  });

  test("ignores errors from obsolete searches", async () => {
    await renderPage();

    const request = deferred();

    mockSearchUsers
      .mockReturnValueOnce(request.promise)
      .mockResolvedValueOnce([JANE]);

    await searchFor("john");
    await searchFor("jane");

    await act(async () => {
      request.reject(new Error("Obsolete error"));
    });

    expect(
      screen.queryByText("Obsolete error")
    ).not.toBeInTheDocument();

    expect(
      screen.getByText(JANE.display_name)
    ).toBeInTheDocument();
  });

  test("aborts active searches when unmounted", async () => {
    const { unmount } = await renderPage();

    const request = deferred();

    mockSearchUsers.mockReturnValueOnce(request.promise);

    await searchFor("john");

    const { signal } = mockSearchUsers.mock.calls[0][1];

    unmount();

    expect(signal.aborted).toBe(true);

    await act(async () => {
      request.resolve([JOHN]);
    });
  });

  test("cancels pending debounce when unmounted", async () => {
    const { unmount } = await renderPage();

    changeSearch("john");

    unmount();

    await advanceTime();

    expect(mockSearchUsers).not.toHaveBeenCalled();
  });
});

/* -------------------- CONTACT ACTIONS -------------------- */

describe("contact actions", () => {
  test("renders message and remove buttons for contacts", async () => {
    await renderPage([JOHN]);

    expect(
      getAction("Message", JOHN)
    ).toBeInTheDocument();

    expect(
      getAction("Remove", JOHN)
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: `Add ${JOHN.display_name}`,
      })
    ).not.toBeInTheDocument();
  });

  test("recognizes existing contacts in search results", async () => {
    await renderPage([JOHN]);

    mockSearchUsers.mockResolvedValue([JOHN]);

    await searchFor("john");

    expect(
      screen.getAllByRole("button", {
        name: `Message ${JOHN.display_name}`,
      })
    ).toHaveLength(2);

    expect(
      screen.queryByRole("button", {
        name: `Add ${JOHN.display_name}`,
      })
    ).not.toBeInTheDocument();
  });

  test("adds a contact", async () => {
    await renderPage();

    mockSearchUsers.mockResolvedValue([JOHN]);

    await searchFor("john");

    mockGetContacts.mockResolvedValue([JOHN]);

    await clickAction("Add", JOHN);

    expect(mockAddContact).toHaveBeenCalledWith(JOHN.id);

    expect(useContactStore.getState().contacts).toEqual([
      JOHN,
    ]);

    expect(
      screen.queryByRole("button", {
        name: `Add ${JOHN.display_name}`,
      })
    ).not.toBeInTheDocument();
  });

  test("removes a contact", async () => {
    await renderPage([JOHN]);

    mockGetContacts.mockResolvedValue([]);

    await clickAction("Remove", JOHN);

    expect(mockRemoveContact).toHaveBeenCalledWith(
      JOHN.id
    );

    expect(
      screen.queryByText(JOHN.display_name)
    ).not.toBeInTheDocument();
  });

  test("displays add contact errors", async () => {
    await renderPage();

    mockSearchUsers.mockResolvedValue([JOHN]);

    mockAddContact.mockRejectedValue(
      new Error("Unable to add contact")
    );

    await searchFor("john");

    await clickAction("Add", JOHN);

    expect(
      screen.getByText("Unable to add contact")
    ).toBeInTheDocument();

    expect(getAction("Add", JOHN)).toBeEnabled();
  });

  test("displays remove contact errors", async () => {
    await renderPage([JOHN]);

    mockRemoveContact.mockRejectedValue(
      new Error("Unable to remove contact")
    );

    await clickAction("Remove", JOHN);

    expect(
      screen.getByText("Unable to remove contact")
    ).toBeInTheDocument();

    expect(
      screen.getByText(JOHN.display_name)
    ).toBeInTheDocument();

    expect(getAction("Remove", JOHN)).toBeEnabled();
  });

  test("prevents duplicate add requests", async () => {
    await renderPage();

    const request = deferred();

    mockSearchUsers.mockResolvedValue([JOHN]);
    mockAddContact.mockReturnValue(request.promise);

    await searchFor("john");

    const button = getAction("Add", JOHN);

    await act(async () => {
      fireEvent.click(button);
      fireEvent.click(button);
    });

    expect(mockAddContact).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();

    mockGetContacts.mockResolvedValue([JOHN]);

    await act(async () => {
      request.resolve();
    });
  });

  test("disables other contact actions during a mutation", async () => {
    await renderPage([JOHN, JANE]);

    const request = deferred();

    mockRemoveContact.mockReturnValue(request.promise);

    await clickAction("Remove", JOHN);

    expect(getAction("Message", JOHN)).toBeDisabled();
    expect(getAction("Remove", JOHN)).toBeDisabled();
    expect(getAction("Message", JANE)).toBeDisabled();
    expect(getAction("Remove", JANE)).toBeDisabled();

    mockGetContacts.mockResolvedValue([JANE]);

    await act(async () => {
      request.resolve();
    });

    expect(getAction("Message", JANE)).toBeEnabled();
  });
});

/* -------------------- CONVERSATION NAVIGATION -------------------- */

describe("opening conversations", () => {
  test("starts a private conversation", async () => {
    await renderPage([JOHN]);

    await clickAction("Message", JOHN);

    expect(mockStartChat).toHaveBeenCalledWith(JOHN.id);
  });

  test("navigates to the returned conversation", async () => {
    await renderPage([JOHN]);

    await clickAction("Message", JOHN);

    expect(mockPush).toHaveBeenCalledWith(
      `/messages/${CONVERSATION_ID}`
    );
  });

  test("does not navigate without a conversation ID", async () => {
    await renderPage([JOHN]);

    mockStartChat.mockResolvedValue(null);

    await clickAction("Message", JOHN);

    expect(mockPush).not.toHaveBeenCalled();

    expect(
      screen.getByText("Unable to open conversation.")
    ).toBeInTheDocument();
  });

  test("displays conversation creation errors", async () => {
    await renderPage([JOHN]);

    mockStartChat.mockRejectedValue(
      new Error("Conversation unavailable")
    );

    await clickAction("Message", JOHN);

    expect(
      screen.getByText("Conversation unavailable")
    ).toBeInTheDocument();

    expect(mockPush).not.toHaveBeenCalled();
  });

  test("prevents duplicate conversation creation", async () => {
    await renderPage([JOHN]);

    const request = deferred();

    mockStartChat.mockReturnValue(request.promise);

    const button = getAction("Message", JOHN);

    await act(async () => {
      fireEvent.click(button);
      fireEvent.click(button);
    });

    expect(mockStartChat).toHaveBeenCalledTimes(1);

    expect(button).toBeDisabled();

    await act(async () => {
      request.resolve(CONVERSATION_ID);
    });

    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  test("does not navigate after unmounting", async () => {
    const { unmount } = await renderPage([JOHN]);

    const request = deferred();

    mockStartChat.mockReturnValue(request.promise);

    await clickAction("Message", JOHN);

    unmount();

    await act(async () => {
      request.resolve(CONVERSATION_ID);
    });

    expect(mockPush).not.toHaveBeenCalled();
  });
});