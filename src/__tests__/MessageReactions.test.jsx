/** @jest-environment jsdom */
// src/__tests__/MessageReactions.test.jsx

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

import MessageReactions, {
  ReactionPicker,
  groupReactions,
} from "@/components/MessageReactions";

import {
  QUICK_REACTIONS,
  REACTION_LABELS,
} from "@/constants/messages";

const USER_ID = "user-1";
const OTHER_USER = "user-2";

const FIRST = QUICK_REACTIONS[0];
const SECOND = QUICK_REACTIONS[1];

function reaction(emoji, userId = USER_ID) {
  return {
    emoji,
    user_id: userId,
  };
}

function group(
  emoji = FIRST,
  count = 1,
  selected = false
) {
  return {
    emoji,
    count,
    selected,
  };
}

/* -------------------- GROUPING -------------------- */

describe("groupReactions", () => {
  test.each([
    undefined,
    null,
    [],
  ])("handles empty reactions: %p", (value) => {
    expect(
      groupReactions(value, USER_ID)
    ).toEqual([]);
  });

  test("reuses the empty result", () => {
    expect(
      groupReactions([], USER_ID)
    ).toBe(
      groupReactions([], USER_ID)
    );
  });

  test("groups a single reaction", () => {
    expect(
      groupReactions(
        [reaction(FIRST)],
        USER_ID
      )
    ).toEqual([
      group(FIRST, 1, true),
    ]);
  });

  test("combines identical reactions", () => {
    expect(
      groupReactions(
        [
          reaction(FIRST),
          reaction(FIRST, OTHER_USER),
        ],
        USER_ID
      )
    ).toEqual([
      group(FIRST, 2, true),
    ]);
  });

  test("marks reactions from other users as unselected", () => {
    expect(
      groupReactions(
        [reaction(FIRST, OTHER_USER)],
        USER_ID
      )
    ).toEqual([
      group(FIRST, 1, false),
    ]);
  });

  test("preserves selection regardless of input order", () => {
    expect(
      groupReactions(
        [
          reaction(FIRST, OTHER_USER),
          reaction(FIRST),
        ],
        USER_ID
      )
    ).toEqual([
      group(FIRST, 2, true),
    ]);
  });

  test("keeps different emojis separate", () => {
    expect(
      groupReactions(
        [
          reaction(FIRST),
          reaction(SECOND, OTHER_USER),
        ],
        USER_ID
      )
    ).toEqual([
      group(FIRST, 1, true),
      group(SECOND, 1, false),
    ]);
  });

  test("uses the configured reaction order", () => {
    const result = groupReactions(
      [
        reaction(SECOND),
        reaction(FIRST),
      ],
      USER_ID
    );

    expect(
      result.map(({ emoji }) => emoji)
    ).toEqual([FIRST, SECOND]);
  });

  test("ignores unsupported reactions", () => {
    expect(
      groupReactions(
        [
          reaction("unsupported"),
          reaction(FIRST),
        ],
        USER_ID
      )
    ).toEqual([
      group(FIRST, 1, true),
    ]);
  });

  test("returns the shared empty result for unsupported reactions", () => {
    expect(
      groupReactions(
        [reaction("unsupported")],
        USER_ID
      )
    ).toBe(
      groupReactions([], USER_ID)
    );
  });

  test("does not mutate the original reactions", () => {
    const reactions = Object.freeze([
      Object.freeze(reaction(FIRST)),
      Object.freeze(reaction(SECOND)),
    ]);

    expect(() =>
      groupReactions(reactions, USER_ID)
    ).not.toThrow();
  });

  test("supports all configured reactions", () => {
    const reactions = QUICK_REACTIONS.map(
      (emoji) => reaction(emoji)
    );

    expect(
      groupReactions(reactions, USER_ID)
    ).toHaveLength(QUICK_REACTIONS.length);
  });
});

/* -------------------- REACTION PICKER -------------------- */

describe("ReactionPicker", () => {
  function setup(props = {}) {
    const onSelect = jest.fn();

    const result = render(
      <ReactionPicker
        isOwn={false}
        onSelect={onSelect}
        {...props}
      />
    );

    const button = screen.getByRole(
      "button",
      { name: "Add reaction" }
    );

    return {
      ...result,
      button,
      onSelect,
    };
  }

  test("starts closed", () => {
    const { button } = setup();

    expect(button).toHaveAttribute(
      "aria-expanded",
      "false"
    );

    expect(
      screen.queryByRole("group")
    ).not.toBeInTheDocument();
  });

  test("opens the reaction picker", () => {
    const { button } = setup();

    fireEvent.click(button);

    expect(button).toHaveAttribute(
      "aria-expanded",
      "true"
    );

    expect(
      screen.getByRole("group", {
        name: "Choose reaction",
      })
    ).toBeInTheDocument();
  });

  test("renders all configured reactions", () => {
    const { button } = setup();

    fireEvent.click(button);

    const picker = screen.getByRole("group");

    expect(
      within(picker).getAllByRole("button")
    ).toHaveLength(QUICK_REACTIONS.length);
  });

  test("closes when toggled again", () => {
    const { button } = setup();

    fireEvent.click(button);
    fireEvent.click(button);

    expect(
      screen.queryByRole("group")
    ).not.toBeInTheDocument();
  });

  test("marks the user's existing reactions", () => {
    const { button } = setup({
      groups: [
        group(FIRST, 2, true),
        group(SECOND, 1, false),
      ],
    });

    fireEvent.click(button);

    const picker = screen.getByRole("group");

    expect(
      within(picker).getByRole("button", {
        name: REACTION_LABELS[FIRST],
      })
    ).toHaveAttribute("aria-pressed", "true");

    expect(
      within(picker).getByRole("button", {
        name: REACTION_LABELS[SECOND],
      })
    ).toHaveAttribute("aria-pressed", "false");
  });

  test("selects a reaction and closes", () => {
    const { button, onSelect } = setup();

    fireEvent.click(button);

    fireEvent.click(
      within(
        screen.getByRole("group")
      ).getByRole("button", {
        name: REACTION_LABELS[FIRST],
      })
    );

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(FIRST);

    expect(
      screen.queryByRole("group")
    ).not.toBeInTheDocument();
  });

  test("allows selecting an existing reaction", () => {
    const { button, onSelect } = setup({
      groups: [group(FIRST, 1, true)],
    });

    fireEvent.click(button);

    fireEvent.click(
      within(
        screen.getByRole("group")
      ).getByRole("button", {
        name: REACTION_LABELS[FIRST],
      })
    );

    expect(onSelect).toHaveBeenCalledWith(FIRST);
  });

  test("closes when clicking outside", () => {
    const { button } = setup();

    fireEvent.click(button);
    fireEvent.pointerDown(document.body);

    expect(
      screen.queryByRole("group")
    ).not.toBeInTheDocument();
  });

  test("stays open when clicking inside", () => {
    const { button } = setup();

    fireEvent.click(button);

    fireEvent.pointerDown(
      screen.getByRole("group")
    );

    expect(
      screen.getByRole("group")
    ).toBeInTheDocument();
  });

  test("closes using Escape", () => {
    const { button } = setup();

    fireEvent.click(button);

    fireEvent.keyDown(document, {
      key: "Escape",
    });

    expect(
      screen.queryByRole("group")
    ).not.toBeInTheDocument();

    expect(button).toHaveFocus();
  });

  test("ignores unrelated keyboard events", () => {
    const { button } = setup();

    fireEvent.click(button);

    fireEvent.keyDown(document, {
      key: "ArrowDown",
    });

    expect(
      screen.getByRole("group")
    ).toBeInTheDocument();
  });

  test("restores button focus after selection", () => {
    const { button } = setup();

    fireEvent.click(button);

    fireEvent.click(
      within(
        screen.getByRole("group")
      ).getByRole("button", {
        name: REACTION_LABELS[FIRST],
      })
    );

    expect(button).toHaveFocus();
  });

  test("aligns the picker for outgoing messages", () => {
    const { button } = setup({
      isOwn: true,
    });

    fireEvent.click(button);

    expect(
      screen.getByRole("group")
    ).toHaveClass("right-0");
  });

  test("aligns the picker for incoming messages", () => {
    const { button } = setup();

    fireEvent.click(button);

    expect(
      screen.getByRole("group")
    ).toHaveClass("left-0");
  });

  test("removes document listeners on unmount", () => {
    const add = jest.spyOn(
      document,
      "addEventListener"
    );

    const remove = jest.spyOn(
      document,
      "removeEventListener"
    );

    try {
      const { button, unmount } = setup();

      fireEvent.click(button);

      const pointerHandler = add.mock.calls.find(
        ([event]) => event === "pointerdown"
      )?.[1];

      const keyHandler = add.mock.calls.find(
        ([event]) => event === "keydown"
      )?.[1];

      expect(pointerHandler).toEqual(
        expect.any(Function)
      );

      expect(keyHandler).toEqual(
        expect.any(Function)
      );

      unmount();

      expect(remove).toHaveBeenCalledWith(
        "pointerdown",
        pointerHandler
      );

      expect(remove).toHaveBeenCalledWith(
        "keydown",
        keyHandler
      );
    } finally {
      add.mockRestore();
      remove.mockRestore();
    }
  });
});

/* -------------------- REACTION BADGES -------------------- */

describe("MessageReactions", () => {
  test("renders nothing without reactions", () => {
    const { container } = render(
      <MessageReactions />
    );

    expect(container).toBeEmptyDOMElement();
  });

  test("renders a reaction count", () => {
    render(
      <MessageReactions
        groups={[group(FIRST, 3)]}
      />
    );

    expect(
      screen.getByRole("button", {
        name: `${REACTION_LABELS[FIRST]}, 3 reactions`,
      })
    ).toHaveTextContent("3");
  });

  test("uses singular accessibility labels", () => {
    render(
      <MessageReactions
        groups={[group(FIRST)]}
      />
    );

    expect(
      screen.getByRole("button", {
        name: `${REACTION_LABELS[FIRST]}, 1 reaction`,
      })
    ).toBeInTheDocument();
  });

  test("renders multiple reaction badges", () => {
    render(
      <MessageReactions
        groups={[
          group(FIRST),
          group(SECOND),
        ]}
      />
    );

    expect(
      screen.getAllByRole("button")
    ).toHaveLength(2);
  });

  test("marks selected reactions", () => {
    render(
      <MessageReactions
        groups={[group(FIRST, 2, true)]}
      />
    );

    expect(
      screen.getByRole("button")
    ).toHaveAttribute("aria-pressed", "true");
  });

  test("toggles a reaction", () => {
    const onToggle = jest.fn();

    render(
      <MessageReactions
        groups={[group(FIRST)]}
        onToggle={onToggle}
      />
    );

    fireEvent.click(
      screen.getByRole("button")
    );

    expect(onToggle).toHaveBeenCalledWith(FIRST);
  });

  test("disables reactions without a handler", () => {
    render(
      <MessageReactions
        groups={[group(FIRST)]}
      />
    );

    expect(
      screen.getByRole("button")
    ).toBeDisabled();
  });

  test("describes removal for selected reactions", () => {
    render(
      <MessageReactions
        groups={[group(FIRST, 1, true)]}
        onToggle={jest.fn()}
      />
    );

    expect(
      screen.getByRole("button")
    ).toHaveAttribute(
      "title",
      "Remove your reaction"
    );
  });

  test("describes addition for unselected reactions", () => {
    render(
      <MessageReactions
        groups={[group(FIRST)]}
        onToggle={jest.fn()}
      />
    );

    expect(
      screen.getByRole("button")
    ).toHaveAttribute("title", "Add reaction");
  });

  test("updates reaction counts when props change", () => {
    const { rerender } = render(
      <MessageReactions
        groups={[group(FIRST, 1)]}
      />
    );

    rerender(
      <MessageReactions
        groups={[group(FIRST, 4, true)]}
      />
    );

    expect(
      screen.getByRole("button")
    ).toHaveTextContent("4");

    expect(
      screen.getByRole("button")
    ).toHaveAttribute("aria-pressed", "true");
  });
});