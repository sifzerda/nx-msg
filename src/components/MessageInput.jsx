// src/components/MessageInput.jsx

"use client";

import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import dynamic from "next/dynamic";

import {
  Send,
  Paperclip,
  LoaderCircle,
  Smile,
  AtSign,
} from "lucide-react";

import useChatStore from "@/store/useChatStore";

import {
  insertEmoji,
  getMentionQuery,
  getMentionSuggestions,
  insertMention,
} from "@/utils/messageUtils";

import {
  isImageFile,
  normalizeFile,
} from "@/utils/fileUtils";

import { FILE_ACCEPT } from "@/constants/attachments";

import {
  MAX_MESSAGE_LENGTH,
  COMPOSER_PICKER,
} from "@/constants/messages";

import { ReplyPreview } from "./MessageReply";
import AttachmentPreview from "./extras/AttachmentPreview";

/* -------------------- CONSTANTS -------------------- */

const EMPTY_MEMBERS = Object.freeze([]);

const EMPTY_CURSOR = Object.freeze({
  start: 0,
  end: 0,
});

const EMPTY_MENTION = Object.freeze({
  query: null,
  index: 0,
});

const PICKER_BUTTON_CLASS =
  "flex shrink-0 items-center justify-center rounded-xl p-2 transition-colors disabled:opacity-50 sm:p-2.5";

/* -------------------- LAZY LOADING -------------------- */

function PickerLoading({ label }) {
  return (
    <div className="flex items-center justify-center gap-2 border-t border-border bg-surface py-8 text-sm text-muted">
      <LoaderCircle size={20} className="animate-spin" />
      Loading {label} picker...
    </div>
  );
}

const GifPicker = dynamic(
  () => import("./extras/GifPicker"),
  {
    ssr: false,
    loading: () => <PickerLoading label="GIF" />,
  }
);

const EmojiPicker = dynamic(
  () => import("./extras/EmojiPicker"),
  {
    ssr: false,
    loading: () => <PickerLoading label="emoji" />,
  }
);

const PICKERS = {
  [COMPOSER_PICKER.GIF]: GifPicker,
  [COMPOSER_PICKER.EMOJI]: EmojiPicker,
};

/* -------------------- HELPERS -------------------- */

async function prepareFile(file) {
  if (!isImageFile(file)) {
    return normalizeFile(file);
  }

  const { compressImage } = await import(
    "@/utils/compressImage"
  );

  return compressImage(file);
}

function getCursor(input) {
  return {
    start: input.selectionStart ?? input.value.length,
    end: input.selectionEnd ?? input.value.length,
  };
}

function sameMentionQuery(first, second) {
  return (
    first?.query === second?.query &&
    first?.start === second?.start &&
    first?.end === second?.end
  );
}

function getPlaceholder(media, replyTo) {
  if (media) return "Add a caption...";
  if (replyTo) return "Type a reply...";

  return "Type a message...";
}

function clearReply() {
  useChatStore.getState().clearReply();
}

/* -------------------- PICKER BUTTON -------------------- */

function PickerButton({
  label,
  active = false,
  expanded,
  disabled,
  onClick,
  children,
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-expanded={expanded}
      className={`${PICKER_BUTTON_CLASS} ${
        active
          ? "bg-accent/20 text-accent"
          : "text-muted hover:bg-surface-secondary hover:text-accent"
      }`}
    >
      {children}
    </button>
  );
}

/* -------------------- MENTION SUGGESTIONS -------------------- */

const MentionSuggestions = memo(
  function MentionSuggestions({
    id,
    suggestions,
    activeIndex,
    onSelect,
    onHighlight,
  }) {
    if (!suggestions.length) return null;

    return (
      <div className="mx-2 overflow-hidden rounded-xl border border-border bg-surface shadow-xl sm:mx-4">
        <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-xs font-medium text-muted">
          <AtSign size={14} />
          Mention a member
        </div>

        <div
          id={id}
          role="listbox"
          aria-label="Mention suggestions"
          className="max-h-56 overflow-y-auto overscroll-contain p-1"
        >
          {suggestions.map((profile, index) => {
            const active = index === activeIndex;

            const name =
              profile.display_name ||
              profile.username ||
              "Member";

            return (
              <button
                key={profile.id}
                id={`${id}-${index}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={active}
                onPointerMove={() => onHighlight(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onSelect(profile)}
                className={`flex w-full min-w-0 items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                  active
                    ? "bg-accent/20 text-accent"
                    : "text-foreground hover:bg-surface-secondary"
                }`}
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-secondary text-sm font-semibold text-foreground">
                  {name.charAt(0).toUpperCase()}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {name}
                  </p>

                  <p className="truncate text-xs text-muted">
                    @{profile.username}
                  </p>
                </div>

                <AtSign
                  size={15}
                  className="shrink-0 text-muted"
                />
              </button>
            );
          })}
        </div>

        <div className="hidden border-t border-border px-3 py-2 text-[11px] text-muted sm:block">
          ↑ ↓ Navigate · Enter Select · Esc Close
        </div>
      </div>
    );
  }
);

/* -------------------- MESSAGE INPUT -------------------- */

function MessageInput({
  onTyping,
  onStopTyping,
  replySenderName,
  userId,
  mentionMembers = EMPTY_MEMBERS,
}) {
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);

  const selectionIdRef = useRef(0);
  const submittingRef = useRef(false);

  const textRef = useRef("");
  const textVersionRef = useRef(0);

  const cursorRef = useRef(EMPTY_CURSOR);
  const pendingCursorRef = useRef(null);

  const [text, setText] = useState("");
  const [media, setMedia] = useState(null);
  const [activePicker, setActivePicker] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [attachmentError, setAttachmentError] = useState(null);

  const [mention, setMention] = useState(EMPTY_MENTION);

  const mentionListId = useId();

  /* -------------------- STORE -------------------- */

  const sending = useChatStore((state) => state.sending);
  const replyTo = useChatStore((state) => state.replyTo);

  /* -------------------- DERIVED STATE -------------------- */

  const attachment =
    media?.type === "file" ? media.value : null;

  const selectedGif =
    media?.type === "gif" ? media.value : null;

  const gifPickerOpen =
    activePicker === COMPOSER_PICKER.GIF;

  const emojiPickerOpen =
    activePicker === COMPOSER_PICKER.EMOJI;

  const ActivePicker = PICKERS[activePicker];

  const pickerDisabled = sending || processing;

  const canMention = mentionMembers.length > 0;

  const mentionSuggestions = useMemo(
    () =>
      mention.query
        ? getMentionSuggestions(
            mentionMembers,
            mention.query.query
          )
        : EMPTY_MEMBERS,
    [mentionMembers, mention.query]
  );

  const selectedMentionIndex = Math.min(
    mention.index,
    Math.max(0, mentionSuggestions.length - 1)
  );

  const mentionsOpen =
    canMention &&
    !activePicker &&
    !pickerDisabled &&
    mentionSuggestions.length > 0;

  const canSend =
    !pickerDisabled &&
    Boolean(text.trim() || media);

  /* -------------------- MENTION STATE -------------------- */

  const closeMentions = useCallback(() => {
    setMention(EMPTY_MENTION);
  }, []);

  const highlightMention = useCallback((index) => {
    setMention((current) =>
      current.index === index
        ? current
        : { ...current, index }
    );
  }, []);

  const syncMentionQuery = useCallback(
    (input) => {
      if (!input || !canMention) {
        closeMentions();
        return;
      }

      const { start, end } = getCursor(input);

      const query = getMentionQuery(
        input.value,
        start,
        end
      );

      setMention((current) => {
        if (sameMentionQuery(current.query, query)) {
          return current;
        }

        return query
          ? { query, index: 0 }
          : EMPTY_MENTION;
      });
    },
    [canMention, closeMentions]
  );

  /* -------------------- CURSOR MANAGEMENT -------------------- */

  const rememberCursor = useCallback(() => {
    const input = inputRef.current;

    if (input) {
      cursorRef.current = getCursor(input);
    }
  }, []);

  function handleSelection() {
    rememberCursor();

    if (
      !activePicker &&
      !pickerDisabled &&
      pendingCursorRef.current === null
    ) {
      syncMentionQuery(inputRef.current);
    }
  }

  const focusInput = useCallback(() => {
    const input = inputRef.current;

    if (!input) return;

    const { start, end } = cursorRef.current;

    input.focus();

    input.setSelectionRange(
      Math.min(start, input.value.length),
      Math.min(end, input.value.length)
    );
  }, []);

  useLayoutEffect(() => {
    const cursor = pendingCursorRef.current;

    if (cursor === null) return;

    inputRef.current?.setSelectionRange(cursor, cursor);

    pendingCursorRef.current = null;
  }, [text]);

  useEffect(() => {
    if (replyTo) focusInput();
  }, [replyTo, focusInput]);

  useEffect(() => {
    return () => {
      selectionIdRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (!mentionsOpen) return;

    document
      .getElementById(
        `${mentionListId}-${selectedMentionIndex}`
      )
      ?.scrollIntoView?.({
        block: "nearest",
        inline: "nearest",
      });
  }, [
    mentionsOpen,
    mentionListId,
    selectedMentionIndex,
    mentionSuggestions,
  ]);

  /* -------------------- TEXT MANAGEMENT -------------------- */

  const updateText = useCallback(
    (value) => {
      textRef.current = value;
      textVersionRef.current += 1;

      setText(value);
      onTyping?.(value);
    },
    [onTyping]
  );

  const applyInsertion = useCallback(
    ({ text: value, cursor }) => {
      cursorRef.current = {
        start: cursor,
        end: cursor,
      };

      pendingCursorRef.current = cursor;

      updateText(value);
    },
    [updateText]
  );

  function handleChange(event) {
    const input = event.target;

    cursorRef.current = getCursor(input);
    pendingCursorRef.current = null;

    updateText(input.value);

    if (activePicker || pickerDisabled) {
      closeMentions();
    } else {
      syncMentionQuery(input);
    }
  }

  function handleBlur() {
    rememberCursor();
    closeMentions();
    onStopTyping?.();
  }

  /* -------------------- MENTION INSERTION -------------------- */

  const selectMention = useCallback(
    (profile) => {
      if (
        !profile?.username ||
        useChatStore.getState().sending ||
        submittingRef.current
      ) {
        return;
      }

      const { start, end } = cursorRef.current;

      const query = getMentionQuery(
        textRef.current,
        start,
        end
      );

      if (!query) {
        closeMentions();
        return;
      }

      const result = insertMention(
        textRef.current,
        profile.username,
        query,
        MAX_MESSAGE_LENGTH
      );

      if (!result) return;

      applyInsertion(result);
      closeMentions();

      inputRef.current?.focus();
    },
    [applyInsertion, closeMentions]
  );

  /* -------------------- PICKERS -------------------- */

  const closePicker = useCallback(() => {
    setActivePicker(null);
    focusInput();
  }, [focusInput]);

  function togglePicker(picker) {
    if (pickerDisabled || submittingRef.current) return;

    closeMentions();

    if (activePicker === picker) {
      closePicker();
      return;
    }

    if (document.activeElement === inputRef.current) {
      rememberCursor();
    }

    setActivePicker(picker);
  }

  const selectEmoji = useCallback(
    (emoji) => {
      if (
        useChatStore.getState().sending ||
        submittingRef.current
      ) {
        return;
      }

      const { start, end } = cursorRef.current;

      const result = insertEmoji(
        textRef.current,
        emoji,
        start,
        end,
        MAX_MESSAGE_LENGTH
      );

      if (!result.inserted) return;

      applyInsertion(result);
      closeMentions();
    },
    [applyInsertion, closeMentions]
  );

  /* -------------------- MEDIA MANAGEMENT -------------------- */

  const replaceMedia = useCallback(
    (nextMedia) => {
      selectionIdRef.current += 1;

      setMedia(nextMedia);
      setProcessing(false);
      setAttachmentError(null);
      setActivePicker(null);

      closeMentions();
      focusInput();
    },
    [closeMentions, focusInput]
  );

  const selectGif = useCallback(
    (gif) => {
      if (
        !gif?.id ||
        useChatStore.getState().sending ||
        submittingRef.current
      ) {
        return;
      }

      replaceMedia({
        type: "gif",
        value: gif,
      });
    },
    [replaceMedia]
  );

  const removeMedia = useCallback(() => {
    if (
      useChatStore.getState().sending ||
      submittingRef.current
    ) {
      return;
    }

    replaceMedia(null);
  }, [replaceMedia]);

  function openFilePicker() {
    if (pickerDisabled || submittingRef.current) return;

    closeMentions();
    setActivePicker(null);

    fileInputRef.current?.click();
  }

  async function handleFileSelection(event) {
    const file = event.target.files?.[0];

    event.target.value = "";

    if (
      !file ||
      useChatStore.getState().sending ||
      submittingRef.current
    ) {
      return;
    }

    const selectionId = ++selectionIdRef.current;

    setProcessing(true);
    setAttachmentError(null);

    closeMentions();

    try {
      const processedFile = await prepareFile(file);

      if (selectionId !== selectionIdRef.current) {
        return;
      }

      replaceMedia({
        type: "file",
        value: processedFile,
      });
    } catch (error) {
      if (selectionId === selectionIdRef.current) {
        setAttachmentError(
          error?.message ||
            "Unable to process attachment"
        );
      }
    } finally {
      if (selectionId === selectionIdRef.current) {
        setProcessing(false);
      }
    }
  }

  /* -------------------- KEYBOARD -------------------- */

  function handleKeyDown(event) {
    if (
      event.nativeEvent.isComposing ||
      event.defaultPrevented
    ) {
      return;
    }

    const { key } = event;

    if (
      mentionsOpen &&
      event.target === inputRef.current
    ) {
      if (key === "ArrowDown" || key === "ArrowUp") {
        event.preventDefault();

        const count = mentionSuggestions.length;
        const direction = key === "ArrowDown" ? 1 : -1;

        highlightMention(
          (selectedMentionIndex + direction + count) % count
        );

        return;
      }

      if (key === "Enter") {
        event.preventDefault();

        selectMention(
          mentionSuggestions[selectedMentionIndex]
        );

        return;
      }

      if (key === "Escape") {
        event.preventDefault();
        closeMentions();
        return;
      }
    }

    if (key !== "Escape") return;

    if (activePicker) {
      event.preventDefault();
      closePicker();
    } else if (replyTo) {
      event.preventDefault();
      clearReply();
    } else if (
      (media || processing) &&
      !sending
    ) {
      event.preventDefault();
      removeMedia();
    }
  }

  /* -------------------- SUBMISSION -------------------- */

  async function handleSubmit(event) {
    event.preventDefault();

    if (
      !canSend ||
      submittingRef.current ||
      useChatStore.getState().sending
    ) {
      return;
    }

    submittingRef.current = true;

    const submittedText = textRef.current;
    const submittedVersion = textVersionRef.current;
    const submittedMedia = media;

    closeMentions();
    setActivePicker(null);

    try {
      onStopTyping?.();

      const success = await useChatStore.getState().send(
        submittedText.trim(),
        attachment,
        userId,
        selectedGif?.id ?? null
      );

      if (!success) return;

      // Preserve any text entered while sending.
      if (textVersionRef.current === submittedVersion) {
        textRef.current = "";
        textVersionRef.current += 1;

        cursorRef.current = EMPTY_CURSOR;
        pendingCursorRef.current = null;

        setText("");
        closeMentions();
      }

      setMedia((current) =>
        current === submittedMedia ? null : current
      );

      setAttachmentError(null);
    } catch (error) {
      setAttachmentError(
        error?.message || "Unable to send message"
      );
    } finally {
      submittingRef.current = false;
    }
  }

  /* -------------------- RENDER -------------------- */

  return (
    <div
      className="w-full min-w-0 shrink-0 bg-background"
      onKeyDown={handleKeyDown}
    >
      {ActivePicker && (
        <ActivePicker
          onSelect={
            gifPickerOpen ? selectGif : selectEmoji
          }
          onClose={closePicker}
        />
      )}

      <ReplyPreview
        message={replyTo}
        senderName={replySenderName}
        onCancel={clearReply}
      />

      {attachmentError && (
        <p
          role="alert"
          className="px-4 py-2 text-sm text-red-400"
        >
          {attachmentError}
        </p>
      )}

      {media && (
        <AttachmentPreview
          file={attachment}
          gif={selectedGif}
          sending={sending}
          onRemove={removeMedia}
        />
      )}

      {mentionsOpen && (
        <MentionSuggestions
          id={mentionListId}
          suggestions={mentionSuggestions}
          activeIndex={selectedMentionIndex}
          onSelect={selectMention}
          onHighlight={highlightMention}
        />
      )}

      <form
        onSubmit={handleSubmit}
        className="flex min-w-0 items-center gap-1 p-2 sm:gap-3 sm:p-4"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={FILE_ACCEPT}
          onChange={handleFileSelection}
          disabled={pickerDisabled}
          hidden
        />

        <PickerButton
          label="Attach a file"
          active={Boolean(attachment)}
          disabled={pickerDisabled}
          onClick={openFilePicker}
        >
          {processing ? (
            <LoaderCircle
              size={22}
              className="animate-spin"
            />
          ) : (
            <Paperclip size={22} />
          )}
        </PickerButton>

        <PickerButton
          label="Choose an emoji"
          active={emojiPickerOpen}
          expanded={emojiPickerOpen}
          disabled={pickerDisabled}
          onClick={() =>
            togglePicker(COMPOSER_PICKER.EMOJI)
          }
        >
          <Smile size={22} />
        </PickerButton>

        <PickerButton
          label="Choose a GIF"
          active={gifPickerOpen || Boolean(selectedGif)}
          expanded={gifPickerOpen}
          disabled={pickerDisabled}
          onClick={() =>
            togglePicker(COMPOSER_PICKER.GIF)
          }
        >
          <span className="rounded border border-current px-1 py-0.5 text-[10px] font-bold leading-none">
            GIF
          </span>
        </PickerButton>

        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={handleChange}
          onSelect={handleSelection}
          onFocus={handleSelection}
          onBlur={handleBlur}
          placeholder={getPlaceholder(media, replyTo)}
          maxLength={MAX_MESSAGE_LENGTH}
          autoComplete="off"
          role={canMention ? "combobox" : undefined}
          aria-label="Message"
          aria-autocomplete={
            canMention ? "list" : undefined
          }
          aria-expanded={
            canMention ? mentionsOpen : undefined
          }
          aria-controls={
            mentionsOpen ? mentionListId : undefined
          }
          aria-activedescendant={
            mentionsOpen
              ? `${mentionListId}-${selectedMentionIndex}`
              : undefined
          }
          className="block min-w-0 flex-1 rounded-xl border border-border bg-surface-secondary px-3 py-3 text-foreground placeholder:text-muted outline-none transition-colors focus:border-accent sm:px-4"
        />

        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send message"
          className="flex shrink-0 items-center justify-center rounded-xl bg-accent p-3 text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {sending ? (
            <LoaderCircle
              size={20}
              className="animate-spin"
            />
          ) : (
            <Send size={20} />
          )}
        </button>
      </form>
    </div>
  );
}

export default memo(MessageInput);