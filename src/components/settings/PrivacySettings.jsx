// src/components/settings/PrivacySettings.jsx

"use client";

import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useShallow } from "zustand/react/shallow";

import {
  ShieldBan,
  ShieldCheck,
  UserRound,
  Search,
  RefreshCw,
  LoaderCircle,
  AlertCircle,
  Info,
  X,
} from "lucide-react";

import useBlockStore from "@/store/useBlockStore";
import SettingsSection from "./SettingsSection";

/* -------------------- CONFIGURATION -------------------- */

const BUTTON_CLASS =
  "flex items-center justify-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50";

const PRIMARY_BUTTON_CLASS =
  "flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50";

const UNBLOCK_ERROR = "Unable to unblock user.";

const dateFormatter = new Intl.DateTimeFormat("en-AU", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

/* -------------------- HELPERS -------------------- */

function formatDate(value) {
  if (!value) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? null
    : dateFormatter.format(date);
}

function getDisplayName(user) {
  return user?.display_name || user?.username || "Unknown user";
}

function filterBlockedUsers(users, query) {
  if (!query) return users;

  return users.filter(
    ({ display_name, username }) =>
      (display_name || "").toLowerCase().includes(query) ||
      (username || "").toLowerCase().includes(query)
  );
}

/* -------------------- SHARED CONTROLS -------------------- */

function ActionButton({
  children,
  icon: Icon,
  spinning = false,
  primary = false,
  className = "",
  ...props
}) {
  return (
    <button
      type="button"
      {...props}
      className={`${primary ? PRIMARY_BUTTON_CLASS : BUTTON_CLASS} ${className}`}
    >
      {Icon && (
        <Icon
          size={16}
          className={spinning ? "animate-spin" : undefined}
          aria-hidden="true"
        />
      )}

      {children}
    </button>
  );
}

function ErrorNotice({ error }) {
  if (!error) return null;

  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-red-500/30 p-3 text-sm text-red-500"
    >
      <AlertCircle size={18} className="shrink-0" aria-hidden="true" />
      <span>{error}</span>
    </div>
  );
}

function SearchInput({ value, onChange }) {
  return (
    <div className="relative">
      <Search
        size={18}
        aria-hidden="true"
        className="absolute left-3 top-1/2 -translate-y-1/2 text-muted"
      />

      <input
        type="search"
        aria-label="Search blocked users"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search blocked users..."
        className="w-full rounded-lg border border-border bg-input py-2.5 pl-10 pr-10 text-sm text-foreground placeholder:text-muted"
      />

      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-foreground"
        >
          <X size={17} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/* -------------------- BLOCKED USER CARD -------------------- */

const BlockedUserCard = memo(function BlockedUserCard({
  user,
  pending,
  onUnblock,
}) {
  const name = getDisplayName(user);
  const blockedDate = formatDate(user.blocked_at);

  return (
    <article className="flex items-center gap-3 rounded-xl border border-border bg-surface-secondary p-3 sm:p-4">
      <div className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-active text-muted">
        <UserRound size={22} aria-hidden="true" />

        {user.avatar_url && (
          <img
            key={user.avatar_url}
            src={user.avatar_url}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 size-full object-cover"
            onError={(event) => {
              event.currentTarget.hidden = true;
            }}
          />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-semibold text-foreground">
          {name}
        </h3>

        {user.username && (
          <p className="truncate text-xs text-muted">
            @{user.username}
          </p>
        )}

        {blockedDate && (
          <p className="mt-1 text-xs text-muted">
            Blocked {blockedDate}
          </p>
        )}
      </div>

      <ActionButton
        icon={pending ? LoaderCircle : ShieldCheck}
        spinning={pending}
        disabled={pending}
        aria-label={`Unblock ${name}`}
        onClick={() => onUnblock(user)}
        className="shrink-0"
      >
        {pending ? "Unblocking..." : "Unblock"}
      </ActionButton>
    </article>
  );
});

/* -------------------- LIST CONTENT -------------------- */

function BlockedUserList({
  users,
  total,
  pendingUsers,
  loading,
  loaded,
  query,
  onUnblock,
}) {
  if (loading && !loaded && total === 0) {
    return (
      <div
        role="status"
        className="flex items-center justify-center gap-2 py-8 text-sm text-muted"
      >
        <LoaderCircle size={20} className="animate-spin" aria-hidden="true" />
        Loading blocked users...
      </div>
    );
  }

  if (loaded && total === 0 && !loading) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border py-10 text-center">
        <ShieldCheck size={32} className="text-muted" aria-hidden="true" />

        <p className="font-medium text-foreground">
          No blocked users
        </p>

        <p className="text-sm text-muted">
          Users you block will appear here.
        </p>
      </div>
    );
  }

  if (query && total > 0 && users.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted">
        No matching blocked users.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {users.map((user) => (
        <BlockedUserCard
          key={user.user_id}
          user={user}
          pending={Boolean(pendingUsers[user.user_id])}
          onUnblock={onUnblock}
        />
      ))}
    </div>
  );
}

/* -------------------- CONFIRMATION DIALOG -------------------- */

function UnblockDialog({
  dialogRef,
  user,
  pending,
  error,
  onCancel,
  onClose,
  onConfirm,
  onDismiss,
}) {
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="unblock-user-title"
      onCancel={onCancel}
      onClose={onClose}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-border bg-surface p-5 text-foreground shadow-xl backdrop:bg-black/60"
    >
      <div className="space-y-4">
        <h2
          id="unblock-user-title"
          className="text-lg font-semibold"
        >
          Unblock {getDisplayName(user)}?
        </h2>

        <p className="text-sm leading-relaxed text-muted">
          This removes your block on this user. Private messaging
          may become available again, provided they have not also
          blocked you.
        </p>

        <ErrorNotice error={error} />

        <div className="flex justify-end gap-2">
          <ActionButton
            autoFocus
            disabled={pending}
            onClick={onDismiss}
          >
            Cancel
          </ActionButton>

          <ActionButton
            primary
            icon={pending ? LoaderCircle : undefined}
            spinning={pending}
            disabled={pending || !user}
            aria-busy={pending}
            onClick={onConfirm}
          >
            {pending ? "Unblocking..." : "Unblock"}
          </ActionButton>
        </div>
      </div>
    </dialog>
  );
}

/* -------------------- PRIVACY SETTINGS -------------------- */

export default function PrivacySettings() {
  const dialogRef = useRef(null);
  const submittingRef = useRef(false);

  const [search, setSearch] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [mutationError, setMutationError] = useState(null);

  const deferredSearch = useDeferredValue(search);
  const query = deferredSearch.trim().toLowerCase();

  const {
    blockedUsers,
    pendingUsers,
    loading,
    loaded,
    error,
    lastFetchedAt,
    fetchBlockedUsers,
    unblock,
  } = useBlockStore(
    useShallow((state) => ({
      blockedUsers: state.blockedUsers,
      pendingUsers: state.pendingUsers,
      loading: state.loading,
      loaded: state.loaded,
      error: state.error,
      lastFetchedAt: state.lastFetchedAt,
      fetchBlockedUsers: state.fetchBlockedUsers,
      unblock: state.unblock,
    }))
  );

  const total = blockedUsers.length;
  const hasPendingMutations = Object.keys(pendingUsers).length > 0;

  const selectedPending = Boolean(
    selectedUser && pendingUsers[selectedUser.user_id]
  );

  const filteredUsers = useMemo(
    () => filterBlockedUsers(blockedUsers, query),
    [blockedUsers, query]
  );

  useEffect(() => {
    void fetchBlockedUsers().catch(() => {
      // Errors are handled by the store.
    });
  }, [fetchBlockedUsers]);

  function handleRefresh() {
    void fetchBlockedUsers({ force: true }).catch(() => {
      // Errors are handled by the store.
    });
  }

  const openConfirmation = useCallback((user) => {
    const dialog = dialogRef.current;

    if (!dialog || dialog.open || submittingRef.current) {
      return;
    }

    setSelectedUser(user);
    setMutationError(null);
    dialog.showModal();
  }, []);

  function clearConfirmation() {
    setSelectedUser(null);
    setMutationError(null);
  }

  function closeConfirmation() {
    if (selectedPending || submittingRef.current) return;

    dialogRef.current?.close();
  }

  function handleCancel(event) {
    if (selectedPending || submittingRef.current) {
      event.preventDefault();
    }
  }

  async function handleUnblock() {
    if (!selectedUser || selectedPending || submittingRef.current) {
      return;
    }

    submittingRef.current = true;
    setMutationError(null);

    try {
      const success = await unblock(selectedUser.user_id);

      if (!success) {
        setMutationError(UNBLOCK_ERROR);
        return;
      }

      dialogRef.current?.close();
    } catch (error) {
      setMutationError(error?.message || UNBLOCK_ERROR);
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-xl font-semibold text-foreground">
          Privacy &amp; safety
        </h1>

        <p className="mt-1 text-sm text-muted">
          Control how other users interact with you.
        </p>
      </header>

      <SettingsSection
        title="Blocked users"
        description="View and manage users you have blocked."
        icon={ShieldBan}
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-lg border border-border bg-surface-secondary p-4">
            <Info
              size={19}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-muted"
            />

            <p className="text-sm leading-relaxed text-muted">
              Blocking prevents both users from sending private
              messages to each other. Existing message history
              and shared group conversations are preserved.
              You can unblock a user at any time.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-medium text-foreground">
              {total} blocked {total === 1 ? "user" : "users"}
            </span>

            <ActionButton
              icon={RefreshCw}
              spinning={loading}
              disabled={loading || hasPendingMutations}
              onClick={handleRefresh}
            >
              Refresh
            </ActionButton>
          </div>

          {total > 0 && (
            <SearchInput value={search} onChange={setSearch} />
          )}

          <ErrorNotice error={error} />

          <BlockedUserList
            users={filteredUsers}
            total={total}
            pendingUsers={pendingUsers}
            loading={loading}
            loaded={loaded}
            query={query}
            onUnblock={openConfirmation}
          />

          {lastFetchedAt && (
            <p className="text-xs text-muted">
              Last refreshed:{" "}
              {new Date(lastFetchedAt).toLocaleTimeString("en-AU")}
            </p>
          )}
        </div>
      </SettingsSection>

      <UnblockDialog
        dialogRef={dialogRef}
        user={selectedUser}
        pending={selectedPending}
        error={mutationError}
        onCancel={handleCancel}
        onClose={clearConfirmation}
        onConfirm={handleUnblock}
        onDismiss={closeConfirmation}
      />
    </div>
  );
}