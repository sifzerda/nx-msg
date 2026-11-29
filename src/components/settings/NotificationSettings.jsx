"use client";

import { useState } from "react";
import { useShallow } from "zustand/react/shallow";

import {
  Bell,
  BellOff,
  BellRing,
  LoaderCircle,
  AlertCircle,
  RefreshCw,
  Volume2,
  Volume1,
  VolumeX,
  Info,
  Play,
  RotateCcw,
} from "lucide-react";

import {
  SOUND_OPTIONS,
  useNotificationSoundStore,
  previewNotificationSound,
} from "@/lib/notificationSounds";

import usePushStore from "@/store/usePushStore";
import SettingsSection from "./SettingsSection";

/* -------------------- CONFIGURATION -------------------- */

const BUTTON_STYLES = {
  primary: "border border-accent bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground hover:bg-accent-hover",
  secondary: "border border-border px-4 py-2.5 text-sm text-foreground hover:bg-surface-hover",
  subtle: "text-xs text-muted hover:text-foreground",
  link: "text-xs text-muted underline hover:text-foreground",
};

const MESSAGE_STYLES = {
  muted: "text-muted",
  warning: "text-amber-500",
  error: "text-red-500",
};

const SOUND_TOGGLES = [
  {
    key: "activeConversation",
    title: "Sounds in active conversation",
    description: "Play sounds even when the conversation is currently open.",
  },
  {
    key: "mentionsOnly",
    title: "Group mentions only",
    description: "Only play group message sounds when someone mentions you. Private messages are unaffected.",
  },
];

const VOLUME_ICON_CLASS = "shrink-0 text-muted";

/* -------------------- SHARED CONTROLS -------------------- */

function ActionButton({
  children,
  icon: Icon,
  variant = "secondary",
  spinning = false,
  disabled = false,
  onClick,
}) {
  const compact = variant === "subtle" || variant === "link";

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex items-center justify-center gap-2 rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_STYLES[variant]}`}
    >
      {Icon && (
        <Icon
          size={compact ? 14 : 17}
          className={spinning ? "animate-spin" : undefined}
          aria-hidden="true"
        />
      )}

      {children}
    </button>
  );
}

function Notice({
  children,
  tone = "muted",
  icon: Icon,
  role,
}) {
  if (!children) return null;

  return (
    <div
      role={role}
      className={`flex items-start gap-2 text-xs leading-relaxed ${MESSAGE_STYLES[tone]}`}
    >
      {Icon && (
        <Icon size={15} className="shrink-0" aria-hidden="true" />
      )}

      <p>{children}</p>
    </div>
  );
}

function LoadingStatus({ children }) {
  return (
    <div
      role="status"
      className="flex items-center gap-2 text-sm text-muted"
    >
      <LoaderCircle
        size={17}
        className="animate-spin"
        aria-hidden="true"
      />

      {children}
    </div>
  );
}

function InfoPanel({ children }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border bg-surface-secondary p-4">
      <Info size={18} className="shrink-0 text-muted" aria-hidden="true" />

      <p className="text-xs leading-relaxed text-muted">
        {children}
      </p>
    </div>
  );
}

function SoundToggle({
  title,
  description,
  checked,
  disabled = false,
  onChange,
}) {
  return (
    <label
      className={`flex items-center justify-between gap-4 ${
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
      }`}
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">
          {title}
        </span>

        <span className="mt-1 block text-xs leading-relaxed text-muted">
          {description}
        </span>
      </span>

      <span className="relative shrink-0">
        <input
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          className="peer sr-only"
        />

        <span className="block h-6 w-11 rounded-full bg-muted/40 transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent" />

        <span className="pointer-events-none absolute left-1 top-1 size-4 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

/* -------------------- PUSH NOTIFICATIONS -------------------- */

function PushNotificationControls() {
  const {
    supported,
    initialized,
    checking,
    enabled,
    preference,
    loading,
    signingOut,
    error,
    warning,
    enable,
    disable,
    refresh,
  } = usePushStore(
    useShallow((state) => ({
      supported: state.supported,
      initialized: state.initialized,
      checking: state.checking,
      enabled: state.enabled,
      preference: state.preference,
      loading: state.loading,
      signingOut: state.signingOut,
      error: state.error,
      warning: state.warning,
      enable: state.enable,
      disable: state.disable,
      refresh: state.refresh,
    }))
  );

  const busy = checking || loading || signingOut;

  const denied =
    supported &&
    typeof Notification !== "undefined" &&
    Notification.permission === "denied";

  const active = enabled && !denied;

  if (!initialized && !error) {
    return <LoadingStatus>Checking notifications...</LoadingStatus>;
  }

  if (!supported) {
    return (
      <Notice icon={BellOff}>
        Push notifications are not supported by this browser.
      </Notice>
    );
  }

  return (
    <div className="space-y-3">
      <div role="status" className="flex items-center gap-2 text-xs text-muted">
        <span
          aria-hidden="true"
          className={`size-2 rounded-full ${active ? "bg-green-500" : "bg-muted"}`}
        />

        {checking
          ? "Checking notifications..."
          : active
            ? "Notifications enabled"
            : "Notifications inactive"}
      </div>

      <ActionButton
        icon={loading ? LoaderCircle : enabled ? BellOff : Bell}
        variant={enabled ? "secondary" : "primary"}
        spinning={loading}
        disabled={busy || (!enabled && denied)}
        onClick={enabled ? disable : enable}
      >
        {loading
          ? "Please wait..."
          : enabled
            ? "Disable notifications"
            : "Enable notifications"}
      </ActionButton>

      {!enabled && (preference || error) && (
        <ActionButton variant="link" disabled={busy} onClick={disable}>
          Disable saved notification preference
        </ActionButton>
      )}

      {denied && (
        <Notice tone="warning">
          Notifications are blocked by your browser.
          Change the site permissions to enable them.
        </Notice>
      )}

      <Notice tone="error" icon={AlertCircle} role="alert">
        {error}
      </Notice>

      <Notice tone="warning" role="status">
        {warning}
      </Notice>

      <ActionButton
        variant="subtle"
        icon={RefreshCw}
        spinning={checking}
        disabled={busy}
        onClick={refresh}
      >
        {error ? "Retry" : "Refresh status"}
      </ActionButton>
    </div>
  );
}

/* -------------------- NOTIFICATION SOUNDS -------------------- */

function NotificationSoundControls() {
  const [previewError, setPreviewError] = useState("");

  const {
    hydrated,
    enabled,
    tone,
    volume,
    activeConversation,
    mentionsOnly,
    updatePreferences,
    resetPreferences,
  } = useNotificationSoundStore(
    useShallow((state) => ({
      hydrated: state.hydrated,
      enabled: state.enabled,
      tone: state.tone,
      volume: state.volume,
      activeConversation: state.activeConversation,
      mentionsOnly: state.mentionsOnly,
      updatePreferences: state.updatePreferences,
      resetPreferences: state.resetPreferences,
    }))
  );

  const toggleValues = { activeConversation, mentionsOnly };
  const VolumeIcon = volume === 0 ? VolumeX : Volume1;

  function update(key, value) {
    setPreviewError("");
    updatePreferences({ [key]: value });
  }

  async function handlePreview() {
    setPreviewError("");

    if (!(await previewNotificationSound())) {
      setPreviewError(
        "Unable to play the sound. Check your browser audio settings."
      );
    }
  }

  function handleReset() {
    setPreviewError("");
    resetPreferences();
  }

  if (!hydrated) {
    return <LoadingStatus>Loading sound preferences...</LoadingStatus>;
  }

  return (
    <div className="space-y-5">
      <SoundToggle
        title="Message sounds"
        description="Play a sound when receiving new messages."
        checked={enabled}
        onChange={(value) => update("enabled", value)}
      />

      <div className="space-y-5 border-t border-border pt-5">
        <div className="space-y-2">
          <label
            htmlFor="notification-tone"
            className="text-sm font-medium text-foreground"
          >
            Notification tone
          </label>

          <div className="flex flex-wrap gap-2">
            <select
              id="notification-tone"
              value={tone}
              disabled={!enabled}
              onChange={(event) => update("tone", event.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-border bg-surface-secondary px-3 py-2.5 text-sm text-foreground outline-none focus:border-accent disabled:opacity-50"
            >
              {SOUND_OPTIONS.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>

            <ActionButton
              icon={Play}
              disabled={!enabled || volume === 0}
              onClick={handlePreview}
            >
              Preview
            </ActionButton>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label
              htmlFor="notification-volume"
              className="text-sm font-medium text-foreground"
            >
              Volume
            </label>

            <span className="text-sm tabular-nums text-muted">
              {volume}%
            </span>
          </div>

          <div className="flex items-center gap-3">
            <VolumeIcon
              size={18}
              className={VOLUME_ICON_CLASS}
              aria-hidden="true"
            />

            <input
              id="notification-volume"
              type="range"
              min={0}
              max={100}
              step={5}
              value={volume}
              disabled={!enabled}
              onChange={(event) => update("volume", Number(event.target.value))}
              className="min-w-0 flex-1 cursor-pointer accent-accent disabled:cursor-not-allowed disabled:opacity-50"
            />

            <Volume2
              size={18}
              className={VOLUME_ICON_CLASS}
              aria-hidden="true"
            />
          </div>
        </div>

        <div className="space-y-5 border-t border-border pt-5">
          {SOUND_TOGGLES.map(({ key, ...config }) => (
            <SoundToggle
              key={key}
              {...config}
              checked={toggleValues[key]}
              disabled={!enabled}
              onChange={(value) => update(key, value)}
            />
          ))}
        </div>
      </div>

      <Notice tone="warning" role="alert">
        {previewError}
      </Notice>

      <InfoPanel>
        Sound preferences are saved on this device.
        Custom sounds play while Messenger is visible and focused.
        Background notification sounds are controlled by your browser
        and operating system.
      </InfoPanel>

      <ActionButton
        variant="subtle"
        icon={RotateCcw}
        onClick={handleReset}
      >
        Reset sound preferences
      </ActionButton>
    </div>
  );
}

/* -------------------- SETTINGS PAGE -------------------- */

export default function NotificationSettings() {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-xl font-semibold text-foreground">
          Notifications
        </h1>

        <p className="mt-1 text-sm text-muted">
          Manage how you receive notifications.
        </p>
      </header>

      <SettingsSection
        title="Push notifications"
        description="Receive notifications for new messages."
        icon={BellRing}
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-muted">
            Receive notifications when Messenger is minimised or closed,
            provided your browser and device support background notifications.
          </p>

          <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border bg-surface-secondary p-4">
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-medium text-foreground">
                Message notifications
              </h3>

              <p className="mt-1 text-xs text-muted">
                Manage your notification preference and this device&apos;s subscription.
              </p>
            </div>

            <PushNotificationControls />
          </div>

          <InfoPanel>
            Your browser may request permission before enabling notifications.
            If permission has been denied, restore it manually in your browser settings.
          </InfoPanel>
        </div>
      </SettingsSection>

      <SettingsSection
        title="Notification sounds"
        description="Customise the sounds played when messages arrive."
        icon={Volume2}
      >
        <NotificationSoundControls />
      </SettingsSection>
    </div>
  );
}