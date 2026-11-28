// src/lib/notificationSounds.js

"use client";

import { create } from "zustand";
import { getPageVisible } from "@/hooks/useBrowser";

/* -------------------- CONFIGURATION -------------------- */

const STORAGE_KEY = "messenger:notification-sounds";
const MIN_SOUND_INTERVAL = 500;
const MAX_AMPLITUDE = 0.18;

const TONES = {
  chime: {
    label: "Chime",
    notes: [[660, 0, 0.15], [880, 0.12, 0.25]],
  },
  pop: {
    label: "Pop",
    notes: [[520, 0, 0.08], [780, 0.06, 0.1]],
  },
  digital: {
    label: "Digital",
    notes: [[880, 0, 0.07], [660, 0.09, 0.07], [1046, 0.18, 0.12]],
  },
  bell: {
    label: "Soft bell",
    notes: [[523.25, 0, 0.4], [783.99, 0, 0.3]],
  },
  double: {
    label: "Double beep",
    notes: [[740, 0, 0.12], [740, 0.18, 0.12]],
  },
};

export const SOUND_OPTIONS = Object.entries(TONES).map(
  ([value, { label }]) => ({ value, label })
);

const DEFAULT_PREFERENCES = Object.freeze({
  enabled: true,
  tone: "chime",
  volume: 60,
  activeConversation: false,
  mentionsOnly: false,
});

/* -------------------- PREFERENCES -------------------- */

function sanitizePreferences(value) {
  const {
    enabled,
    tone,
    volume,
    activeConversation,
    mentionsOnly,
  } = value ?? {};

  return {
    enabled:
      typeof enabled === "boolean"
        ? enabled
        : DEFAULT_PREFERENCES.enabled,

    tone: Object.hasOwn(TONES, tone)
      ? tone
      : DEFAULT_PREFERENCES.tone,

    volume: Number.isFinite(volume)
      ? Math.round(Math.min(100, Math.max(0, volume)))
      : DEFAULT_PREFERENCES.volume,

    activeConversation: activeConversation === true,
    mentionsOnly: mentionsOnly === true,
  };
}

function loadPreferences() {
  try {
    return sanitizePreferences(
      JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}")
    );
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

function savePreferences(preferences) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(preferences)
    );
  } catch {
    // Preferences remain available in memory.
  }
}

/* -------------------- STORE -------------------- */

export const useNotificationSoundStore = create((set, get) => ({
  ...DEFAULT_PREFERENCES,
  hydrated: false,

  hydrate() {
    if (!get().hydrated) {
      set({
        ...loadPreferences(),
        hydrated: true,
      });
    }
  },

  updatePreferences(preferences) {
    const current = get();
    const next = sanitizePreferences({
      ...current,
      ...preferences,
    });

    const changed = Object.keys(next).some(
      (key) => next[key] !== current[key]
    );

    if (!changed) return;

    set(next);
    savePreferences(next);
  },

  resetPreferences() {
    get().updatePreferences(DEFAULT_PREFERENCES);
  },
}));

/* -------------------- AUDIO CONTEXT -------------------- */

let audioContext = null;
let resumeRequest = null;
let lastSoundAt = -Infinity;

function getAudioContext() {
  if (typeof window === "undefined") return null;

  if (audioContext && audioContext.state !== "closed") {
    return audioContext;
  }

  const AudioContext =
    window.AudioContext || window.webkitAudioContext;

  audioContext = AudioContext ? new AudioContext() : null;

  return audioContext;
}

async function unlockAudio() {
  try {
    const context = getAudioContext();

    if (!context) return false;
    if (context.state === "running") return true;

    if (!resumeRequest) {
      resumeRequest = context
        .resume()
        .then(() => context.state === "running")
        .catch(() => false)
        .finally(() => {
          resumeRequest = null;
        });
    }

    return await resumeRequest;
  } catch {
    return false;
  }
}

/* -------------------- INITIALISATION -------------------- */

export function initializeNotificationSounds() {
  if (typeof window === "undefined") return () => {};

  useNotificationSoundStore.getState().hydrate();

  let active = true;

  function handleInteraction(event) {
    if (
      active &&
      event.isTrusted &&
      useNotificationSoundStore.getState().enabled
    ) {
      void unlockAudio();
    }
  }

  function handleStorage(event) {
    if (event.key === STORAGE_KEY || event.key === null) {
      useNotificationSoundStore.setState(loadPreferences());
    }
  }

  const listeners = [
    ["pointerdown", handleInteraction, { passive: true }],
    ["keydown", handleInteraction],
    ["storage", handleStorage],
  ];

  for (const [event, handler, options] of listeners) {
    window.addEventListener(event, handler, options);
  }

  return () => {
    active = false;

    for (const [event, handler] of listeners) {
      window.removeEventListener(event, handler);
    }
  };
}

/* -------------------- TONE PLAYBACK -------------------- */

function playNote(context, frequency, start, duration, amplitude) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const end = start + duration;

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(frequency, start);

  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(amplitude, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  oscillator.connect(gain);
  gain.connect(context.destination);

  oscillator.onended = () => {
    oscillator.disconnect();
    gain.disconnect();
  };

  oscillator.start(start);
  oscillator.stop(end + 0.01);
}

function playTone(context, tone, volume) {
  if (context?.state !== "running" || volume <= 0) {
    return false;
  }

  const { notes } = TONES[tone] ?? TONES.chime;
  const startTime = context.currentTime + 0.01;
  const amplitude = (volume / 100) * MAX_AMPLITUDE / notes.length;

  for (const [frequency, offset, duration] of notes) {
    playNote(
      context,
      frequency,
      startTime + offset,
      duration,
      amplitude
    );
  }

  return true;
}

/* -------------------- SOUND PREVIEW -------------------- */

export async function previewNotificationSound() {
  try {
    if (!(await unlockAudio())) return false;

    const { tone, volume } =
      useNotificationSoundStore.getState();

    return playTone(audioContext, tone, volume);
  } catch {
    return false;
  }
}

/* -------------------- INCOMING MESSAGES -------------------- */

function canPlayIncomingSound({
  message,
  userId,
  isActiveChat,
  isGroup,
  preferences,
}) {
  if (
    !message?.id ||
    !message.sender_id ||
    !userId ||
    message.sender_id === userId
  ) {
    return false;
  }

  const {
    hydrated,
    enabled,
    volume,
    activeConversation,
    mentionsOnly,
  } = preferences;

  if (!hydrated || !enabled || volume === 0) {
    return false;
  }

  if (!getPageVisible() || !document.hasFocus()) {
    return false;
  }

  if (isActiveChat && !activeConversation) {
    return false;
  }

  if (isGroup && mentionsOnly) {
    return (
      Array.isArray(message.mentions) &&
      message.mentions.some(
        (mention) => mention?.user_id === userId
      )
    );
  }

  return true;
}

export function playIncomingMessageSound({
  message,
  userId,
  isActiveChat = false,
  isGroup = false,
}) {
  const preferences = useNotificationSoundStore.getState();

  if (
    !canPlayIncomingSound({
      message,
      userId,
      isActiveChat,
      isGroup,
      preferences,
    })
  ) {
    return false;
  }

  // Never queue sounds before browser audio permission.
  if (audioContext?.state !== "running") {
    return false;
  }

  const now = Date.now();

  if (now - lastSoundAt < MIN_SOUND_INTERVAL) {
    return false;
  }

  try {
    const played = playTone(
      audioContext,
      preferences.tone,
      preferences.volume
    );

    if (played) lastSoundAt = now;

    return played;
  } catch {
    // Audio failures must never interrupt messaging.
    return false;
  }
}