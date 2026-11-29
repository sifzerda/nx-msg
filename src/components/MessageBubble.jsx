// src/components/MessageBubble.jsx

"use client";

import {
  memo,
  useCallback,
  useMemo,
  useState,
  useId,
} from "react";

import {
  Check,
  CheckCheck,
  ChevronDown,
  Clock,
  Reply,
} from "lucide-react";

import { getPreviewUrlFromParts } from "@/utils/previewUrlPolicy";
import { splitMessageText } from "@/utils/urlUtils";
import { highlightMentionParts } from "@/utils/messageUtils";

import { QuotedMessage } from "./MessageReply";

import MessageReactions, {
  ReactionPicker,
  groupReactions,
} from "./MessageReactions";

import MessageAttachment from "./extras/MessageAttachment";
import GifMessage from "./extras/GifMessage";
import LinkPreview from "./extras/LinkPreview";

const EMPTY_ARRAY = Object.freeze([]);

const EMPTY_CONTENT = Object.freeze({
  parts: EMPTY_ARRAY,
  previewUrl: null,
});

const TIME_FORMATTER = new Intl.DateTimeFormat("en-AU", {
  hour: "numeric",
  minute: "2-digit",
});

/* -------------------- HELPERS -------------------- */

function parseContent(content) {
  if (!content?.trim()) {
    return EMPTY_CONTENT;
  }

  const parts = splitMessageText(content);

  return {
    parts,
    previewUrl: getPreviewUrlFromParts(parts),
  };
}

function formatTime(value) {
  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? ""
    : TIME_FORMATTER.format(date);
}

function getReceiptDetails(members, createdAt) {
  const messageTime = Date.parse(createdAt);

  if (!Number.isFinite(messageTime)) {
    return EMPTY_ARRAY;
  }

  const details = [];

  for (const member of members) {
    if (
      member.joinedTime <= 0 ||
      !(member.joinedTime <= messageTime)
    ) {
      continue;
    }

    details.push({
      userId: member.userId,
      name: member.name,
      hasRead:
        member.readTime > 0 &&
        member.readTime >= messageTime,
    });
  }

  return details.sort(
    (a, b) =>
      Number(b.hasRead) - Number(a.hasRead) ||
      a.name.localeCompare(b.name)
  );
}

/* -------------------- MESSAGE TEXT -------------------- */

const MessageText = memo(function MessageText({
  parts,
  isOwn,
  hasMedia,
  userId,
}) {
  if (!parts.length) return null;

  const linkClass = isOwn
    ? "text-white hover:text-blue-200"
    : "text-blue-400 hover:text-blue-300";

  const mentionClass = isOwn
    ? "bg-white/15 text-white"
    : "bg-blue-500/15 text-blue-300";

  return (
    <p
      className={`whitespace-pre-wrap wrap-break-word [overflow-wrap:anywhere] text-sm ${
        hasMedia ? "mt-2" : ""
      }`}
    >
      {parts.map((part, index) => {
        if (part.type === "link") {
          return (
            <a
              key={index}
              href={part.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`underline underline-offset-2 transition-colors ${linkClass}`}
            >
              {part.value}
            </a>
          );
        }

        if (part.type === "mention") {
          const mentionsMe = part.userId === userId;

          return (
            <span
              key={index}
              title={
                mentionsMe
                  ? "Mentioned you"
                  : `Mentioned @${part.username}`
              }
              className={`rounded px-0.5 font-semibold ${
                mentionsMe
                  ? "bg-amber-400/20 text-amber-300"
                  : mentionClass
              }`}
            >
              {part.value}
            </span>
          );
        }

        return part.value;
      })}
    </p>
  );
});

/* -------------------- READ RECEIPT ICON -------------------- */

function ReceiptIcon({
  read,
  highlighted = read,
  label,
}) {
  const Icon = read ? CheckCheck : Check;

  return (
    <Icon
      size={15}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={highlighted ? "text-cyan-300" : undefined}
    />
  );
}

/* -------------------- RECEIPT DETAILS -------------------- */

const ReceiptDetails = memo(function ReceiptDetails({
  id,
  createdAt,
  members,
  readCount,
  recipientCount,
}) {
  const details = useMemo(
    () => getReceiptDetails(members, createdAt),
    [members, createdAt]
  );

  return (
    <div
      id={id}
      className="mt-2 min-w-0 rounded-xl border border-white/15 bg-black/15 p-2.5"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-white">
          Read receipts
        </span>

        <span className="text-[11px] text-blue-200">
          {readCount}/{recipientCount}
        </span>
      </div>

      <ul className="max-h-56 space-y-1 overflow-y-auto overscroll-contain">
        {details.map(({ userId, name, hasRead }) => {
          const Icon = hasRead ? CheckCheck : Clock;

          return (
            <li
              key={userId}
              className="flex min-w-0 items-center gap-2 rounded-lg px-1.5 py-1.5"
            >
              <div
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-semibold text-white"
              >
                {Array.from(name.trim())[0]?.toUpperCase() || "?"}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-white">
                  {name}
                </p>

                <p className="text-[10px] text-blue-200">
                  {hasRead ? "Seen" : "Not seen yet"}
                </p>
              </div>

              <Icon
                size={hasRead ? 15 : 14}
                aria-hidden="true"
                className={`shrink-0 ${
                  hasRead
                    ? "text-cyan-300"
                    : "text-blue-200"
                }`}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
});

/* -------------------- GROUP STATUS -------------------- */

const GroupMessageStatus = memo(function GroupMessageStatus({
  createdAt,
  time,
  isRead,
  showReadStatus,
  readCount,
  recipientCount,
  members,
}) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();

  return (
    <div className="mt-1 min-w-0">
      <div className="flex flex-wrap items-center justify-end gap-1 text-[11px] text-blue-200">
        <time dateTime={createdAt}>{time}</time>

        {showReadStatus && (
          <ReceiptIcon
            read={isRead}
            label={isRead ? "Read" : "Sent"}
          />
        )}

        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={expanded ? detailsId : undefined}
          onClick={() => setExpanded((value) => !value)}
          title="View group read receipts"
          className="flex items-center gap-1 rounded px-1 py-0.5 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
        >
          <ReceiptIcon
            read={readCount > 0}
            highlighted={readCount === recipientCount}
          />

          <span>
            Seen by {readCount} of {recipientCount}
          </span>

          <ChevronDown
            size={12}
            aria-hidden="true"
            className={`transition-transform motion-reduce:transition-none ${
              expanded ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>

      {expanded && (
        <ReceiptDetails
          id={detailsId}
          createdAt={createdAt}
          members={members}
          readCount={readCount}
          recipientCount={recipientCount}
        />
      )}
    </div>
  );
});

/* -------------------- MESSAGE STATUS -------------------- */

const MessageStatus = memo(function MessageStatus({
  createdAt,
  isOwn,
  isRead,
  showReadStatus,
  groupReadCount,
  groupRecipientCount,
  receiptMembers = EMPTY_ARRAY,
}) {
  const time = useMemo(
    () => formatTime(createdAt),
    [createdAt]
  );

  const hasGroupReceipts =
    isOwn &&
    Number.isInteger(groupReadCount) &&
    Number.isInteger(groupRecipientCount) &&
    groupRecipientCount > 0;

  if (hasGroupReceipts) {
    return (
      <GroupMessageStatus
        createdAt={createdAt}
        time={time}
        isRead={isRead}
        showReadStatus={showReadStatus}
        readCount={groupReadCount}
        recipientCount={groupRecipientCount}
        members={receiptMembers}
      />
    );
  }

  return (
    <div
      className={`mt-1 flex min-w-0 flex-wrap items-center justify-end gap-1 text-[11px] ${
        isOwn ? "text-blue-200" : "text-gray-400"
      }`}
    >
      <time dateTime={createdAt}>{time}</time>

      {isOwn && showReadStatus && (
        <ReceiptIcon
          read={isRead}
          label={isRead ? "Read" : "Sent"}
        />
      )}
    </div>
  );
});

/* -------------------- MESSAGE ACTIONS -------------------- */

const MessageActions = memo(function MessageActions({
  isOwn,
  groups,
  onReply,
  onReact,
}) {
  if (!onReply && !onReact) return null;

  return (
    <div
      className={`flex shrink-0 items-center transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 ${
        isOwn ? "order-first" : "order-last"
      }`}
    >
      {onReact && (
        <ReactionPicker
          isOwn={isOwn}
          groups={groups}
          onSelect={onReact}
        />
      )}

      {onReply && (
        <button
          type="button"
          onClick={onReply}
          aria-label="Reply to message"
          title="Reply to message"
          className="rounded-full p-2 text-gray-500 transition-colors hover:bg-gray-800 hover:text-blue-400"
        >
          <Reply size={17} />
        </button>
      )}
    </div>
  );
});

/* -------------------- MESSAGE BUBBLE -------------------- */

function MessageBubble({
  message,
  isOwn,
  isRead,
  showReadStatus = true,
  groupReadCount,
  groupRecipientCount,
  receiptMembers,
  quotedMessage,
  quotedSenderName,
  onReply,
  onJumpToMessage,
  reactions = EMPTY_ARRAY,
  userId,
  onToggleReaction,
}) {
  const {
    id,
    content,
    mentions,
    created_at: createdAt,
    reply_to_id: replyToId,
    gif_id: gifId,
    attachment_type: attachmentType,
    attachment_path: attachmentPath,
    attachment_name: attachmentName,
    attachment_size: attachmentSize,
  } = message;

  const canReply = typeof onReply === "function";
  const canReact = typeof onToggleReaction === "function";

  const actionCount = Number(canReply) + Number(canReact);

  const hasAttachment =
    Boolean(attachmentPath) &&
    (attachmentType === "image" || attachmentType === "file");

  const hasMedia = Boolean(gifId) || hasAttachment;

  const mentionsMe =
    !isOwn &&
    Array.isArray(mentions) &&
    mentions.some((mention) => mention?.user_id === userId);

  const { parts: textParts, previewUrl } = useMemo(
    () => parseContent(content),
    [content]
  );

  const parts = useMemo(
    () => highlightMentionParts(textParts, mentions),
    [textParts, mentions]
  );

  const reactionGroups = useMemo(
    () => groupReactions(reactions, userId),
    [reactions, userId]
  );

  const handleReaction = useCallback(
    (emoji) => onToggleReaction?.(id, emoji),
    [id, onToggleReaction]
  );

  const handleReply = useCallback(
    () => onReply?.(message),
    [message, onReply]
  );

  const handleJump = useCallback(
    () => onJumpToMessage?.(replyToId),
    [replyToId, onJumpToMessage]
  );

  const widthClass =
    actionCount === 2
      ? "max-w-[calc(100%-80px)]"
      : actionCount === 1
        ? "max-w-[calc(100%-44px)]"
        : "max-w-full";

  const reactionHandler = canReact
    ? handleReaction
    : undefined;

  return (
    <div
      className={`group flex min-w-0 items-center gap-1 sm:gap-2 ${
        isOwn ? "justify-end" : "justify-start"
      }`}
    >
      {actionCount > 0 && (
        <MessageActions
          isOwn={isOwn}
          groups={reactionGroups}
          onReply={canReply ? handleReply : undefined}
          onReact={reactionHandler}
        />
      )}

      <div
        className={`min-w-0 ${widthClass} sm:max-w-[75%] ${
          previewUrl ? "w-96" : ""
        }`}
      >
        <div
          className={`min-w-0 rounded-2xl px-4 py-2.5 ${
            isOwn
              ? "rounded-br-sm bg-blue-600 text-white"
              : "rounded-bl-sm bg-gray-800 text-gray-100"
          } ${
            mentionsMe ? "ring-1 ring-amber-400/50" : ""
          }`}
        >
          {replyToId && (
            <QuotedMessage
              message={quotedMessage}
              senderName={quotedSenderName}
              isOwn={isOwn}
              onClick={
                quotedMessage && onJumpToMessage
                  ? handleJump
                  : undefined
              }
            />
          )}

          {gifId && (
            <GifMessage
              key={gifId}
              gifId={gifId}
            />
          )}

          {hasAttachment && (
            <MessageAttachment
              type={attachmentType}
              path={attachmentPath}
              name={attachmentName}
              size={attachmentSize}
              userId={userId}
            />
          )}

          {parts.length > 0 && (
            <MessageText
              parts={parts}
              isOwn={isOwn}
              hasMedia={hasMedia}
              userId={userId}
            />
          )}

          {previewUrl && userId && (
            <LinkPreview
              messageId={id}
              userId={userId}
              url={previewUrl}
            />
          )}

          <MessageStatus
            createdAt={createdAt}
            isOwn={isOwn}
            isRead={isRead}
            showReadStatus={showReadStatus}
            groupReadCount={groupReadCount}
            groupRecipientCount={groupRecipientCount}
            receiptMembers={receiptMembers}
          />
        </div>

        {reactionGroups.length > 0 && (
          <MessageReactions
            groups={reactionGroups}
            isOwn={isOwn}
            onToggle={reactionHandler}
          />
        )}
      </div>
    </div>
  );
}

export default memo(MessageBubble);