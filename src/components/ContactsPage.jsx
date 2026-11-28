// src/components/ContactsPage.jsx

"use client";

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useShallow } from "zustand/react/shallow";

import {
  ArrowLeft,
  Users,
  UserRound,
  UserPlus,
  UserMinus,
  MessageCircle,
  Search,
  LoaderCircle,
} from "lucide-react";

import useContactStore from "@/store/useContactStore";
import { normalizeSearch, searchUsers } from "@/lib/contacts";
import { startChat } from "@/lib/messages";

/* -------------------- CONSTANTS -------------------- */

const EMPTY_RESULTS = Object.freeze([]);

const SEARCH_DELAY = 300;
const MIN_QUERY_LENGTH = 2;

const SEARCH_CACHE_TTL = 60_000;
const MAX_SEARCH_CACHE_ENTRIES = 20;

const BUTTON_CLASS = "flex shrink-0 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";

const CONTACT_ACTIONS = {
  add: {
    icon: UserPlus,
    label: "Add",
    pendingLabel: "Adding...",
    className:
      "bg-accent text-accent-foreground hover:bg-accent-hover",
    compact: false,
  },

  remove: {
    icon: UserMinus,
    label: "Remove",
    pendingLabel: "Removing...",
    className:
      "bg-red-600/15 text-red-400 hover:bg-red-600/25",
    compact: true,
  },

  message: {
    icon: MessageCircle,
    label: "Message",
    pendingLabel: "Opening...",
    className:
      "bg-accent text-accent-foreground hover:bg-accent-hover",
    compact: true,
  },
};

const EXISTING_CONTACT_ACTIONS = ["message", "remove"];
const NEW_CONTACT_ACTIONS = ["add"];

/* -------------------- SEARCH HOOK -------------------- */

function useUserSearch() {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState(null);

  const cacheRef = useRef(new Map());

  const searchQuery = normalizeSearch(query);
  const canSearch = searchQuery.length >= MIN_QUERY_LENGTH;

  const currentSearch =
    canSearch && search?.query === searchQuery
      ? search
      : null;

  useEffect(() => {
    if (!canSearch) return;

    const cache = cacheRef.current;
    const cached = cache.get(searchQuery);

    // A valid cache entry needs no timer or network request.
    if (cached?.expiresAt > Date.now()) {
      cache.delete(searchQuery);
      cache.set(searchQuery, cached);

      return;
    }

    cache.delete(searchQuery);

    const controller = new AbortController();
    const { signal } = controller;

    const timer = setTimeout(async () => {
      try {
        const results = await searchUsers(searchQuery, {
          signal,
        });

        if (signal.aborted) return;

        cache.set(searchQuery, {
          results,
          expiresAt: Date.now() + SEARCH_CACHE_TTL,
        });

        if (cache.size > MAX_SEARCH_CACHE_ENTRIES) {
          cache.delete(cache.keys().next().value);
        }

        setSearch({
          query: searchQuery,
          results,
          error: "",
        });
      } catch (error) {
        if (signal.aborted) return;

        setSearch({
          query: searchQuery,
          results: EMPTY_RESULTS,
          error: error?.message || "Unable to search users.",
        });
      }
    }, SEARCH_DELAY);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, canSearch]);

  function changeQuery(value) {
    const nextQuery = normalizeSearch(value);

    if (nextQuery !== searchQuery) {
      const cached = cacheRef.current.get(nextQuery);

      setSearch(
        nextQuery.length >= MIN_QUERY_LENGTH &&
        cached?.expiresAt > Date.now()
          ? {
              query: nextQuery,
              results: cached.results,
              error: "",
            }
          : null
      );
    }

    setQuery(value);
  }

  return {
    query,
    changeQuery,
    canSearch,
    results: currentSearch?.results ?? EMPTY_RESULTS,
    error: currentSearch?.error ?? "",
    searching: canSearch && !currentSearch,
  };
}

/* -------------------- CONTACT CARD -------------------- */

function ContactActionButton({
  action,
  userId,
  name,
  pending,
  onAction,
}) {
  const config = CONTACT_ACTIONS[action];

  const busy =
    pending?.id === userId &&
    pending.action === action;

  const Icon = busy ? LoaderCircle : config.icon;

  const label = busy
    ? config.pendingLabel
    : config.label;

  return (
    <button
      type="button"
      disabled={Boolean(pending)}
      onClick={() => onAction(userId, action)}
      aria-label={`${config.label} ${name}`}
      aria-busy={busy}
      title={`${config.label} ${name}`}
      className={`${BUTTON_CLASS} ${config.className}`}
    >
      <Icon
        size={16}
        className={busy ? "animate-spin" : undefined}
        aria-hidden="true"
      />

      <span className={config.compact ? "hidden sm:inline" : undefined}>
        {label}
      </span>
    </button>
  );
}

const ContactCard = memo(function ContactCard({
  user,
  isContact = false,
  pending,
  onAction,
}) {
  const name =
    user.display_name ||
    user.username ||
    "Unknown user";

  const actions = isContact
    ? EXISTING_CONTACT_ACTIONS
    : NEW_CONTACT_ACTIONS;

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-surface-secondary">
          <UserRound
            size={22}
            className="text-muted"
            aria-hidden="true"
          />
        </div>

        <div className="min-w-0">
          <h3 className="truncate font-semibold text-foreground">
            {name}
          </h3>

          {user.username && (
            <p className="truncate text-sm text-muted">
              @{user.username}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {actions.map((action) => (
          <ContactActionButton
            key={action}
            action={action}
            userId={user.id}
            name={name}
            pending={pending}
            onAction={onAction}
          />
        ))}
      </div>
    </div>
  );
});

/* -------------------- CONTACT LIST -------------------- */

const ContactList = memo(function ContactList({
  contacts,
  loading,
  pending,
  onAction,
}) {
  if (loading && !contacts.length) {
    return (
      <p role="status" className="text-gray-400">
        Loading contacts...
      </p>
    );
  }

  if (!contacts.length) {
    return (
      <p className="text-gray-400">
        You haven&apos;t added any contacts yet.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {contacts.map((contact) => (
        <ContactCard
          key={contact.id}
          user={contact}
          isContact
          pending={pending}
          onAction={onAction}
        />
      ))}
    </div>
  );
});

/* -------------------- USER SEARCH -------------------- */

const UserSearch = memo(function UserSearch({
  contactIds,
  pending,
  onAction,
}) {
  const {
    query,
    changeQuery,
    canSearch,
    results,
    error,
    searching,
  } = useUserSearch();

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search
          size={20}
          aria-hidden="true"
          className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
        />

        <input
          type="search"
          aria-label="Search users"
          placeholder="Search users..."
          autoComplete="off"
          value={query}
          onChange={(event) =>
            changeQuery(event.target.value)
          }
          className="w-full rounded-xl border border-border bg-input py-3 pl-12 pr-4 text-foreground placeholder:text-muted focus:border-accent"
        />
      </div>

      {searching && (
        <div
          role="status"
          className="flex items-center gap-2 text-sm text-muted"
        >
          <LoaderCircle
            size={16}
            className="animate-spin"
          />

          Searching...
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}

      {results.length > 0 && (
        <div className="space-y-3">
          {results.map((user) => (
            <ContactCard
              key={user.id}
              user={user}
              isContact={contactIds.has(user.id)}
              pending={pending}
              onAction={onAction}
            />
          ))}
        </div>
      )}

      {canSearch &&
        !searching &&
        !error &&
        !results.length && (
          <p className="text-sm text-muted">
            No users found.
          </p>
        )}
    </div>
  );
});

/* -------------------- CONTACTS PAGE -------------------- */

export default function ContactsPage() {
  const router = useRouter();

  const {
    contacts,
    loading,
    error,
  } = useContactStore(
    useShallow((state) => ({
      contacts: state.contacts,
      loading: state.loading,
      error: state.error,
    }))
  );

  const [pending, setPending] = useState(null);
  const [actionError, setActionError] = useState(null);

  const pendingRef = useRef(false);
  const mountedRef = useRef(false);

  const contactIds = useMemo(
    () => new Set(
      contacts.map((contact) => contact.id)
    ),
    [contacts]
  );

  useEffect(() => {
    mountedRef.current = true;

    void useContactStore.getState().fetchContacts();

    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleAction = useCallback(
    async (id, action) => {
      if (
        !id ||
        pendingRef.current ||
        !Object.hasOwn(CONTACT_ACTIONS, action)
      ) {
        return;
      }

      pendingRef.current = true;

      setPending({ id, action });
      setActionError(null);

      try {
        if (action === "message") {
          const conversationId = await startChat(id);

          if (!conversationId) {
            throw new Error("Unable to open conversation.");
          }

          if (mountedRef.current) {
            router.push(`/messages/${conversationId}`);
          }

          return;
        }

        const { add, remove } = useContactStore.getState();

        await (action === "add" ? add(id) : remove(id));
      } catch (error) {
        if (mountedRef.current) {
          setActionError(
            error?.message || "Unable to complete action."
          );
        }
      } finally {
        pendingRef.current = false;

        if (mountedRef.current) {
          setPending(null);
        }
      }
    },
    [router]
  );

  const visibleError = actionError || error;

  return (
    <div className="min-h-screen bg-gray-950 p-4 text-white sm:p-6">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="flex items-center gap-4">
          <Link
            href="/messages"
            aria-label="Back to messages"
            className="rounded-lg bg-gray-800 p-3 hover:bg-gray-700"
          >
            <ArrowLeft size={20} />
          </Link>

          <div className="min-w-0">
            <h1 className="flex items-center gap-3 text-3xl font-bold">
              <Users className="shrink-0 text-blue-400" />
              Contacts
            </h1>

            <p className="mt-1 text-gray-400">
              Find people and manage your contacts.
            </p>
          </div>
        </header>

        {visibleError && (
          <p
            role="alert"
            className="rounded-lg border border-red-800 bg-red-950 p-3 text-red-300"
          >
            {visibleError}
          </p>
        )}

        <div className="grid gap-8 md:grid-cols-2">
          <section className="min-w-0 space-y-4">
            <h2 className="text-xl font-semibold">
              Find People
            </h2>

            <UserSearch
              contactIds={contactIds}
              pending={pending}
              onAction={handleAction}
            />
          </section>

          <section className="min-w-0 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-semibold">
                My Contacts
              </h2>

              <span className="rounded-full bg-gray-800 px-2.5 py-1 text-xs tabular-nums text-gray-400">
                {contacts.length}
              </span>
            </div>

            <ContactList
              contacts={contacts}
              loading={loading}
              pending={pending}
              onAction={handleAction}
            />
          </section>
        </div>
      </div>
    </div>
  );
}