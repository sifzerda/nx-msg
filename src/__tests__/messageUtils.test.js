// messageUtils.test.js

import {
  describe,
  test,
  expect,
} from "@jest/globals";

import {
  MAX_MESSAGE_LENGTH,
  MAX_NOTIFICATION_LENGTH,
  MAX_MENTION_SUGGESTIONS,
} from "@/constants/messages";

import {
  getDateKey,
  formatMessageDate,
  groupMessagesByDate,
  truncateText,
  insertEmoji,
  getMessagePreview,
  getNotificationPreview,
  getMentionQuery,
  getMentionSuggestions,
  insertMention,
  highlightMentionParts,
} from "@/utils/messageUtils";

/* -------------------- HELPERS -------------------- */

function member(username, displayName = username) {
  return {
    profile: {
      id: `user-${username}`,
      username,
      display_name: displayName,
    },
  };
}

/* -------------------- DATES -------------------- */

describe("getDateKey", () => {
  test("formats a local date", () => {
    expect(
      getDateKey(new Date(2026, 10, 28, 12))
    ).toBe("2026-11-28");
  });

  test("pads single-digit months and days", () => {
    expect(
      getDateKey(new Date(2026, 0, 5))
    ).toBe("2026-01-05");
  });

  test("accepts timestamps", () => {
    const date = new Date(2026, 10, 28, 12);

    expect(getDateKey(date.getTime())).toBe(
      "2026-11-28"
    );
  });

  test.each(["invalid", undefined, NaN])(
    "handles invalid date %p",
    (value) => {
      expect(getDateKey(value)).toBe("unknown");
    }
  );
});

describe("formatMessageDate", () => {
  const now = new Date(2026, 10, 28, 12);

  test("formats today's messages", () => {
    expect(
      formatMessageDate(
        new Date(2026, 10, 28, 8),
        now
      )
    ).toBe("Today");
  });

  test("formats yesterday's messages", () => {
    expect(
      formatMessageDate(
        new Date(2026, 10, 27, 20),
        now
      )
    ).toBe("Yesterday");
  });

  test("handles yesterday across month boundaries", () => {
    expect(
      formatMessageDate(
        new Date(2026, 9, 31),
        new Date(2026, 10, 1)
      )
    ).toBe("Yesterday");
  });

  test("handles yesterday across year boundaries", () => {
    expect(
      formatMessageDate(
        new Date(2025, 11, 31),
        new Date(2026, 0, 1)
      )
    ).toBe("Yesterday");
  });

  test("formats older dates using Australian formatting", () => {
    const date = new Date(2026, 10, 20);

    const expected = new Intl.DateTimeFormat("en-AU", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);

    expect(formatMessageDate(date, now)).toBe(expected);
  });

  test("handles invalid dates", () => {
    expect(
      formatMessageDate("invalid", now)
    ).toBe("Unknown date");
  });
});

describe("groupMessagesByDate", () => {
  test("returns no groups for an empty array", () => {
    expect(groupMessagesByDate([])).toEqual([]);
  });

  test("groups consecutive messages from the same day", () => {
    const first = {
      id: "1",
      created_at: new Date(2026, 10, 27, 8),
    };

    const second = {
      id: "2",
      created_at: new Date(2026, 10, 27, 18),
    };

    const third = {
      id: "3",
      created_at: new Date(2026, 10, 28, 9),
    };

    expect(
      groupMessagesByDate([first, second, third])
    ).toEqual([
      {
        key: "2026-11-27",
        date: first.created_at,
        messages: [first, second],
      },
      {
        key: "2026-11-28",
        date: third.created_at,
        messages: [third],
      },
    ]);
  });

  test("preserves original message references", () => {
    const message = {
      id: "1",
      created_at: new Date(2026, 10, 28),
    };

    expect(
      groupMessagesByDate([message])[0].messages[0]
    ).toBe(message);
  });

  test("does not mutate the input array", () => {
    const messages = Object.freeze([
      Object.freeze({
        id: "1",
        created_at: new Date(2026, 10, 28),
      }),
    ]);

    expect(() =>
      groupMessagesByDate(messages)
    ).not.toThrow();
  });

  test("groups consecutive invalid dates", () => {
    const messages = [
      { id: "1", created_at: "invalid" },
      { id: "2", created_at: "unknown" },
    ];

    expect(groupMessagesByDate(messages)).toEqual([
      {
        key: "unknown",
        date: "invalid",
        messages,
      },
    ]);
  });

  test("preserves input order rather than sorting", () => {
    const messages = [
      { id: "1", created_at: new Date(2026, 10, 28) },
      { id: "2", created_at: new Date(2026, 10, 27) },
      { id: "3", created_at: new Date(2026, 10, 28) },
    ];

    expect(
      groupMessagesByDate(messages).map(
        (group) => group.key
      )
    ).toEqual([
      "2026-11-28",
      "2026-11-27",
      "2026-11-28",
    ]);
  });
});

/* -------------------- TEXT TRUNCATION -------------------- */

describe("truncateText", () => {
  test("preserves short text", () => {
    expect(truncateText("Hello", 10)).toBe("Hello");
  });

  test("preserves text at the exact limit", () => {
    expect(truncateText("Hello", 5)).toBe("Hello");
  });

  test("adds an ellipsis when truncating", () => {
    expect(truncateText("Hello world", 5)).toBe("Hell…");
  });

  test("handles a one-character limit", () => {
    expect(truncateText("Hello", 1)).toBe("…");
  });

  test("rounds fractional limits down", () => {
    expect(truncateText("Hello world", 5.9)).toBe(
      "Hell…"
    );
  });

  test("preserves complete Unicode code points", () => {
    expect(truncateText("😀😀😀😀", 3)).toBe("😀😀…");
  });

  test("preserves Unicode text within the code-point limit", () => {
    expect(truncateText("😀😀", 2)).toBe("😀😀");
  });

  test.each([null, undefined, 123, {}, []])(
    "rejects non-string input %p",
    (value) => {
      expect(truncateText(value)).toBe("");
    }
  );

  test.each([0, -1, NaN, Infinity, "5"])(
    "rejects invalid limit %p",
    (limit) => {
      expect(truncateText("Hello", limit)).toBe("");
    }
  );

  test("uses the configured notification limit", () => {
    const text = "a".repeat(MAX_NOTIFICATION_LENGTH + 10);

    expect(truncateText(text)).toBe(
      "a".repeat(MAX_NOTIFICATION_LENGTH - 1) + "…"
    );
  });
});

/* -------------------- EMOJI INSERTION -------------------- */

describe("insertEmoji", () => {
  test("inserts an emoji into empty text", () => {
    expect(insertEmoji("", "😀", 0, 0)).toEqual({
      text: "😀",
      cursor: 2,
      inserted: true,
    });
  });

  test("inserts an emoji at the beginning", () => {
    expect(insertEmoji("Hello", "😀", 0, 0)).toEqual({
      text: "😀Hello",
      cursor: 2,
      inserted: true,
    });
  });

  test("inserts an emoji in the middle", () => {
    expect(insertEmoji("Hello", "😀", 2, 2)).toEqual({
      text: "He😀llo",
      cursor: 4,
      inserted: true,
    });
  });

  test("inserts an emoji at the end", () => {
    expect(insertEmoji("Hello", "😀", 5, 5)).toEqual({
      text: "Hello😀",
      cursor: 7,
      inserted: true,
    });
  });

  test("replaces selected text", () => {
    expect(
      insertEmoji("Hello world", "😀", 6, 11)
    ).toEqual({
      text: "Hello 😀",
      cursor: 8,
      inserted: true,
    });
  });

  test("clamps negative cursor positions", () => {
    expect(insertEmoji("abc", "😀", -10, -10)).toEqual({
      text: "😀abc",
      cursor: 2,
      inserted: true,
    });
  });

  test("clamps cursor positions beyond the text", () => {
    expect(insertEmoji("abc", "😀", 100, 100)).toEqual({
      text: "abc😀",
      cursor: 5,
      inserted: true,
    });
  });

  test("defaults missing cursor positions to the end", () => {
    expect(insertEmoji("abc", "😀")).toEqual({
      text: "abc😀",
      cursor: 5,
      inserted: true,
    });
  });

  test("handles reversed selection positions", () => {
    expect(insertEmoji("abc", "😀", 2, 1)).toEqual({
      text: "ab😀c",
      cursor: 4,
      inserted: true,
    });
  });

  test("treats non-string text as empty", () => {
    expect(insertEmoji(null, "😀", 0, 0)).toEqual({
      text: "😀",
      cursor: 2,
      inserted: true,
    });
  });

  test.each(["", null, undefined, 123])(
    "rejects invalid emoji %p",
    (emoji) => {
      expect(insertEmoji("abc", emoji, 1, 1)).toEqual({
        text: "abc",
        cursor: 1,
        inserted: false,
      });
    }
  );

  test("rejects insertion exceeding the length limit", () => {
    expect(insertEmoji("abc", "😀", 3, 3, 4)).toEqual({
      text: "abc",
      cursor: 3,
      inserted: false,
    });
  });

  test("allows insertion at the exact length limit", () => {
    expect(insertEmoji("abc", "😀", 3, 3, 5)).toEqual({
      text: "abc😀",
      cursor: 5,
      inserted: true,
    });
  });

  test("allows replacement when the final length fits", () => {
    expect(insertEmoji("abcde", "😀", 1, 4, 5)).toEqual({
      text: "a😀e",
      cursor: 3,
      inserted: true,
    });
  });

  test("uses the configured message length limit", () => {
    const text = "a".repeat(MAX_MESSAGE_LENGTH);

    expect(
      insertEmoji(text, "😀", text.length, text.length)
    ).toEqual({
      text,
      cursor: text.length,
      inserted: false,
    });
  });
});

/* -------------------- MESSAGE PREVIEWS -------------------- */

describe("getMessagePreview", () => {
  test.each([
    [null, "Message unavailable"],
    [{}, "Message"],
    [{ content: "   " }, "Message"],
    [{ content: " Hello " }, "Hello"],
    [{ gif_id: "gif-1" }, "GIF"],
    [{ gif_id: "gif-1", content: "Funny" }, "GIF: Funny"],
    [{ attachment_type: "image" }, "Photo"],
    [
      { attachment_type: "image", content: "Holiday" },
      "Photo: Holiday",
    ],
    [{ attachment_type: "file" }, "Attachment"],
    [
      {
        attachment_type: "file",
        attachment_name: "report.pdf",
      },
      "report.pdf",
    ],
    [
      {
        attachment_type: "file",
        attachment_name: "report.pdf",
        content: "My report",
      },
      "My report",
    ],
  ])("formats %p", (message, expected) => {
    expect(getMessagePreview(message)).toBe(expected);
  });

  test("prioritises GIFs over attachment types", () => {
    expect(
      getMessagePreview({
        gif_id: "gif-1",
        attachment_type: "image",
      })
    ).toBe("GIF");
  });
});

describe("getNotificationPreview", () => {
  test.each([
    [null, "Sent you a message"],
    [{}, "Sent you a message"],
    [{ content: " Hello " }, "Hello"],
    [{ gif_id: "gif-1" }, "Sent you a GIF"],
    [{ gif_id: "gif-1", content: "Funny" }, "GIF: Funny"],
    [{ attachment_type: "image" }, "Sent you a photo"],
    [
      { attachment_type: "image", content: "Holiday" },
      "Photo: Holiday",
    ],
    [{ attachment_type: "file" }, "Sent you a file"],
    [
      {
        attachment_type: "file",
        attachment_name: " report.pdf ",
      },
      "Sent you a file: report.pdf",
    ],
    [
      {
        attachment_type: "file",
        content: "My report",
      },
      "File: My report",
    ],
  ])("formats notification for %p", (message, expected) => {
    expect(getNotificationPreview(message)).toBe(expected);
  });

  test("truncates long notification content", () => {
    const content = "a".repeat(MAX_NOTIFICATION_LENGTH + 20);

    const result = getNotificationPreview({ content });

    expect(result).toHaveLength(MAX_NOTIFICATION_LENGTH);
    expect(result.endsWith("…")).toBe(true);
  });
});

/* -------------------- MENTION QUERIES -------------------- */

describe("getMentionQuery", () => {
  test("recognises an empty mention", () => {
    expect(getMentionQuery("@", 1)).toEqual({
      query: "",
      start: 0,
      end: 1,
    });
  });

  test("recognises a mention at the start", () => {
    expect(getMentionQuery("@john", 5)).toEqual({
      query: "john",
      start: 0,
      end: 5,
    });
  });

  test("recognises a mention after whitespace", () => {
    expect(getMentionQuery("Hey @jo", 7)).toEqual({
      query: "jo",
      start: 4,
      end: 7,
    });
  });

  test.each(["(", "[", "{", "\n", "\t"])(
    "recognises mentions after %p",
    (prefix) => {
      expect(
        getMentionQuery(`${prefix}@jo`, 4)
      ).toEqual({
        query: "jo",
        start: 1,
        end: 4,
      });
    }
  );

  test("supports usernames with underscores and numbers", () => {
    expect(getMentionQuery("@john_123", 9)).toEqual({
      query: "john_123",
      start: 0,
      end: 9,
    });
  });

  test("includes the remaining username when editing", () => {
    expect(
      getMentionQuery("Hey @john there", 7)
    ).toEqual({
      query: "jo",
      start: 4,
      end: 9,
    });
  });

  test("detects the most recent mention", () => {
    const text = "@john hello @ja";

    expect(getMentionQuery(text, text.length)).toEqual({
      query: "ja",
      start: 12,
      end: 15,
    });
  });

  test.each([
    "hello",
    "john@example.com",
    "hello@john",
    "@john ",
    "@john-doe",
    "hello,@john",
  ])("rejects non-matching text %p", (text) => {
    expect(getMentionQuery(text, text.length)).toBeNull();
  });

  test("rejects non-collapsed selections", () => {
    expect(getMentionQuery("@john", 1, 5)).toBeNull();
  });

  test.each([-1, 100, 1.5, undefined])(
    "rejects invalid cursor position %p",
    (position) => {
      expect(getMentionQuery("@john", position)).toBeNull();
    }
  );

  test("rejects non-string text", () => {
    expect(getMentionQuery(null, 0)).toBeNull();
  });
});

/* -------------------- MENTION SUGGESTIONS -------------------- */

describe("getMentionSuggestions", () => {
  const members = [
    member("johnny", "Johnny Smith"),
    member("alex", "John Alexander"),
    member("john", "John Smith"),
    member("bigjohn", "Big John"),
    member("jane", "Jane Smith"),
  ];

  test("prioritises exact username matches", () => {
    expect(
      getMentionSuggestions(members, "john")[0].username
    ).toBe("john");
  });

  test("ranks username and display name matches", () => {
    expect(
      getMentionSuggestions(members, "john").map(
        (profile) => profile.username
      )
    ).toEqual([
      "john",
      "johnny",
      "alex",
      "bigjohn",
    ]);
  });

  test("matches case-insensitively", () => {
    expect(
      getMentionSuggestions(members, "JOHN")
    ).toEqual(
      getMentionSuggestions(members, "john")
    );
  });

  test("matches partial display names", () => {
    expect(
      getMentionSuggestions(members, "smith").map(
        (profile) => profile.username
      )
    ).toEqual(["jane", "john", "johnny"]);
  });

  test("sorts equal-ranking matches alphabetically", () => {
    expect(
      getMentionSuggestions([
        member("zack"),
        member("alex"),
        member("ben"),
      ]).map((profile) => profile.username)
    ).toEqual(["alex", "ben", "zack"]);
  });

  test("ignores invalid or missing profiles", () => {
    expect(
      getMentionSuggestions([
        {},
        { profile: null },
        member(""),
        member("invalid-name"),
        member("invalid name"),
        member("valid_user"),
      ])
    ).toEqual([member("valid_user").profile]);
  });

  test("returns an empty array when nothing matches", () => {
    expect(
      getMentionSuggestions(members, "unknown")
    ).toEqual([]);
  });

  test("handles an empty membership list", () => {
    expect(getMentionSuggestions([], "john")).toEqual([]);
  });

  test("limits the number of suggestions", () => {
    const users = Array.from(
      { length: MAX_MENTION_SUGGESTIONS + 10 },
      (_, index) => member(`user_${index}`)
    );

    expect(
      getMentionSuggestions(users)
    ).toHaveLength(MAX_MENTION_SUGGESTIONS);
  });

  test("preserves original profile references", () => {
    const user = member("john");

    expect(
      getMentionSuggestions([user], "john")[0]
    ).toBe(user.profile);
  });

  test("does not mutate the members array", () => {
    const users = Object.freeze([
      member("zack"),
      member("alex"),
    ]);

    expect(() =>
      getMentionSuggestions(users)
    ).not.toThrow();
  });
});

/* -------------------- MENTION INSERTION -------------------- */

describe("insertMention", () => {
  test("inserts a username into an empty mention", () => {
    expect(
      insertMention("@", "john", {
        start: 0,
        end: 1,
      })
    ).toEqual({
      text: "@john ",
      cursor: 6,
    });
  });

  test("replaces a partially typed username", () => {
    expect(
      insertMention("Hey @jo", "john", {
        start: 4,
        end: 7,
      })
    ).toEqual({
      text: "Hey @john ",
      cursor: 10,
    });
  });

  test("replaces the complete username when editing", () => {
    const text = "Hey @john there";
    const query = getMentionQuery(text, 7);

    expect(
      insertMention(text, "jane", query)
    ).toEqual({
      text: "Hey @jane there",
      cursor: 10,
    });
  });

  test("does not duplicate existing whitespace", () => {
    expect(
      insertMention("@jo hello", "john", {
        start: 0,
        end: 3,
      })
    ).toEqual({
      text: "@john hello",
      cursor: 6,
    });
  });

  test("supports underscores and numbers", () => {
    expect(
      insertMention("@", "john_123", {
        start: 0,
        end: 1,
      })
    ).toEqual({
      text: "@john_123 ",
      cursor: 10,
    });
  });

  test.each(["", "john doe", "john-doe", "@john", null])(
    "rejects invalid username %p",
    (username) => {
      expect(
        insertMention("@jo", username, {
          start: 0,
          end: 3,
        })
      ).toBeNull();
    }
  );

  test.each([
    null,
    {},
    { start: -1, end: 3 },
    { start: 0, end: 100 },
    { start: 2, end: 1 },
    { start: 0.5, end: 3 },
    { start: 0, end: 1.5 },
    { start: 1, end: 3 },
  ])("rejects invalid mention range %p", (range) => {
    expect(
      insertMention("@jo", "john", range)
    ).toBeNull();
  });

  test("rejects non-string text", () => {
    expect(
      insertMention(null, "john", {
        start: 0,
        end: 1,
      })
    ).toBeNull();
  });

  test("rejects insertion exceeding the maximum length", () => {
    expect(
      insertMention("@jo", "john", {
        start: 0,
        end: 3,
      }, 5)
    ).toBeNull();
  });

  test("allows insertion at the exact maximum length", () => {
    expect(
      insertMention("@jo", "john", {
        start: 0,
        end: 3,
      }, 6)
    ).toEqual({
      text: "@john ",
      cursor: 6,
    });
  });
});

/* -------------------- MENTION HIGHLIGHTING -------------------- */

describe("highlightMentionParts", () => {
  const john = {
    user_id: "user-john",
    username: "john",
  };

  const jane = {
    user_id: "user-jane",
    username: "jane",
  };

  function text(value) {
    return { type: "text", value };
  }

  function mention(value, user) {
    return {
      type: "mention",
      value,
      userId: user.user_id,
      username: user.username,
    };
  }

  test("highlights a known mention", () => {
    expect(
      highlightMentionParts(
        [text("Hello @john!")],
        [john]
      )
    ).toEqual([
      text("Hello "),
      mention("@john", john),
      text("!"),
    ]);
  });

  test("highlights multiple users", () => {
    expect(
      highlightMentionParts(
        [text("@john and @jane")],
        [john, jane]
      )
    ).toEqual([
      mention("@john", john),
      text(" and "),
      mention("@jane", jane),
    ]);
  });

  test("highlights repeated mentions", () => {
    expect(
      highlightMentionParts(
        [text("@john @john")],
        [john]
      )
    ).toEqual([
      mention("@john", john),
      text(" "),
      mention("@john", john),
    ]);
  });

  test("preserves surrounding punctuation", () => {
    expect(
      highlightMentionParts(
        [text("(@john)")],
        [john]
      )
    ).toEqual([
      text("("),
      mention("@john", john),
      text(")"),
    ]);
  });

  test("preserves link parts", () => {
    const link = {
      type: "link",
      value: "https://example.com/@john",
      url: "https://example.com/@john",
    };

    const parts = [
      link,
      text(" @john"),
    ];

    const result = highlightMentionParts(parts, [john]);

    expect(result[0]).toBe(link);

    expect(result).toEqual([
      link,
      text(" "),
      mention("@john", john),
    ]);
  });

  test("does not highlight unknown mentions", () => {
    const parts = [text("@unknown")];

    expect(
      highlightMentionParts(parts, [john])
    ).toBe(parts);
  });

  test("does not highlight partial usernames", () => {
    const parts = [text("@johnny")];

    expect(
      highlightMentionParts(parts, [john])
    ).toBe(parts);
  });

  test("uses case-sensitive mention metadata matching", () => {
    const parts = [text("@JOHN")];

    expect(
      highlightMentionParts(parts, [john])
    ).toBe(parts);
  });

  test("does not highlight email-style tokens", () => {
    const parts = [text("hello@john.com")];

    expect(
      highlightMentionParts(parts, [john])
    ).toBe(parts);
  });

  test.each([null, undefined, [], {}])(
    "preserves parts when mention metadata is %p",
    (metadata) => {
      const parts = [text("@john")];

      expect(
        highlightMentionParts(parts, metadata)
      ).toBe(parts);
    }
  );

  test("ignores invalid mention metadata", () => {
    const parts = [text("@john")];

    expect(
      highlightMentionParts(parts, [
        null,
        {},
        { username: "john" },
        { username: "john", user_id: 123 },
        { username: "john-doe", user_id: "user-1" },
      ])
    ).toBe(parts);
  });

  test("preserves original text when no changes are required", () => {
    const parts = [text("Hello world")];

    expect(
      highlightMentionParts(parts, [john])
    ).toBe(parts);
  });

  test("preserves an empty parts array", () => {
    const parts = [];

    expect(
      highlightMentionParts(parts, [john])
    ).toBe(parts);
  });

  test("does not mutate input parts or metadata", () => {
    const parts = Object.freeze([
      Object.freeze(text("@john")),
    ]);

    const metadata = Object.freeze([
      Object.freeze({ ...john }),
    ]);

    expect(() =>
      highlightMentionParts(parts, metadata)
    ).not.toThrow();
  });
});