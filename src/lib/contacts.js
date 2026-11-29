// src/lib/contacts.js

import { createClient } from "@/lib/supabase/client";
import { isUuid } from "@/utils/validation";

const supabase = createClient();

const PROFILE_COLUMNS = "id, username, display_name, avatar_url";

const MIN_SEARCH_LENGTH = 2;
const MAX_SEARCH_LENGTH = 100;
const SEARCH_LIMIT = 20;

/* -------------------- HELPERS -------------------- */

function validateContactId(contactId) {
  if (!isUuid(contactId)) {
    throw new Error("Invalid contact ID.");
  }
}

export function normalizeSearch(query) {
  if (typeof query !== "string") return "";

  return query
    .trim()
    .slice(0, MAX_SEARCH_LENGTH)
    .replace(/[%_,()."\\]/g, "")
    .trim();
}

async function requireUserId() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user?.id) {
    throw new Error("Not authenticated");
  }

  return user.id;
}

async function requireContactUser(contactId) {
  validateContactId(contactId);
  return requireUserId();
}

/* -------------------- SEARCH -------------------- */

export async function searchUsers(query, { signal } = {}) {
  const search = normalizeSearch(query);

  if (search.length < MIN_SEARCH_LENGTH) {
    return [];
  }

  signal?.throwIfAborted();

  const userId = await requireUserId();

  signal?.throwIfAborted();

  let request = supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .or(
      `username.ilike.%${search}%,display_name.ilike.%${search}%`
    )
    .neq("id", userId)
    .order("username", { ascending: true })
    .order("id", { ascending: true })
    .limit(SEARCH_LIMIT);

  if (signal) {
    request = request.abortSignal(signal);
  }

  const { data, error } = await request;

  signal?.throwIfAborted();

  if (error) throw error;

  return data ?? [];
}

/* -------------------- CONTACTS -------------------- */

export async function getContacts() {
  const userId = await requireUserId();

  const { data, error } = await supabase
    .from("contacts")
    .select(`
      id,
      profiles!contacts_contact_id_fkey (
        ${PROFILE_COLUMNS}
      )
    `)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data ?? [])
    .filter((row) => row.profiles)
    .map(({ id, profiles }) => ({
      ...profiles,
      relationId: id,
    }));
}

/* -------------------- ADD CONTACT -------------------- */

export async function addContact(contactId) {
  const userId = await requireContactUser(contactId);

  if (userId.toLowerCase() === contactId.toLowerCase()) {
    throw new Error("You cannot add yourself");
  }

  const { error } = await supabase
    .from("contacts")
    .insert({
      user_id: userId,
      contact_id: contactId,
    });

  if (error) throw error;
}

/* -------------------- REMOVE CONTACT -------------------- */

export async function removeContact(contactId) {
  const userId = await requireContactUser(contactId);

  const { error } = await supabase
    .from("contacts")
    .delete()
    .eq("user_id", userId)
    .eq("contact_id", contactId);

  if (error) throw error;
}