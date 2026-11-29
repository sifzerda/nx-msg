// src/components/settings/AppearanceSettings.jsx

"use client";

import { memo, useId } from "react";
import { useShallow } from "zustand/react/shallow";

import {
  Palette,
  Check,
  CheckCheck,
  RotateCcw,
  Minus,
  Plus,
  Send,
  Paperclip,
  UserRound,
} from "lucide-react";

import useAppearanceStore from "@/store/useAppearanceStore";

import {
  THEMES,
  ACCENT_COLORS,
  BUBBLE_SHAPES,
  MESSAGE_FONT_SIZE,
  DEFAULT_APPEARANCE,
  isDefaultAppearance,
} from "@/themes/appearance";

/* -------------------- CONFIGURATION -------------------- */

const BUTTON_CLASS = "flex items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40";

const THEME_OPTIONS = [
  [
    "system",
    {
      label: "System",
      description: "Follow your device appearance",
    },
  ],
  ...Object.entries(THEMES),
];

const ACCENT_OPTIONS = Object.entries(ACCENT_COLORS);
const BUBBLE_OPTIONS = Object.entries(BUBBLE_SHAPES);

const GROUPS = [
  {
    key: "theme",
    title: "Theme",
    description: "Choose your application colour scheme.",
    legend: "Application theme",
    options: THEME_OPTIONS,
    gridClass: "grid-cols-2 gap-3 lg:grid-cols-3",
  },
  {
    key: "accent",
    title: "Accent colour",
    description: "Customise buttons and outgoing messages.",
    legend: "Accent colour",
    options: ACCENT_OPTIONS,
    gridClass: "grid-cols-4 gap-2",
  },
  {
    key: "messageFontSize",
    title: "Message font size",
    description: "Adjust the size of conversation text.",
  },
  {
    key: "bubbleShape",
    title: "Bubble shape",
    description: "Choose the corner style of your messages.",
    legend: "Message bubble shape",
    options: BUBBLE_OPTIONS,
    gridClass: "grid-cols-2 gap-3",
  },
];

/* -------------------- SHARED CONTROLS -------------------- */

function ResetButton({ disabled, onClick, all = false }) {
  return (
    <button
      type="button"
      className={BUTTON_CLASS}
      disabled={disabled}
      onClick={onClick}
    >
      <RotateCcw size={all ? 15 : 14} aria-hidden="true" />
      {all ? "Reset all" : "Reset"}
    </button>
  );
}

function SettingsGroup({
  title,
  description,
  onReset,
  isDefault,
  children,
}) {
  return (
    <section className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-foreground">
            {title}
          </h3>

          <p className="mt-1 text-sm text-muted">
            {description}
          </p>
        </div>

        <ResetButton disabled={isDefault} onClick={onReset} />
      </div>

      {children}
    </section>
  );
}

function OptionCard({
  name,
  value,
  selected,
  onChange,
  children,
}) {
  return (
    <label className="relative block cursor-pointer">
      <input
        type="radio"
        name={name}
        value={value}
        checked={selected}
        onChange={() => onChange(value)}
        className="peer sr-only"
      />

      <span
        className={`block h-full rounded-xl border-2 p-3 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent ${
          selected
            ? "border-accent bg-surface-active"
            : "border-border bg-surface hover:bg-surface-hover"
        }`}
      >
        {children}
      </span>
    </label>
  );
}

function OptionLabel({ label, selected, description }) {
  return (
    <>
      <span className="mt-2 flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-foreground">
          {label}
        </span>

        {selected && <Check size={16} aria-hidden="true" />}
      </span>

      {description && (
        <span className="mt-1 block text-xs text-muted">
          {description}
        </span>
      )}
    </>
  );
}

/* -------------------- OPTION PREVIEWS -------------------- */

const ThemePreview = memo(function ThemePreview({ id, accent }) {
  if (id === "system") {
    return (
      <span
        aria-hidden="true"
        className="flex h-20 overflow-hidden rounded-lg"
      >
        <span className="flex flex-1 items-center justify-center bg-slate-100 text-slate-900">
          Light
        </span>

        <span className="flex flex-1 items-center justify-center bg-gray-950 text-white">
          Dark
        </span>
      </span>
    );
  }

  const colors = THEMES[id].colors;

  return (
    <span
      aria-hidden="true"
      className="block space-y-2 rounded-lg p-3"
      style={{ backgroundColor: colors.background }}
    >
      <span
        className="block h-5 w-3/4 rounded-md"
        style={{ backgroundColor: colors["bubble-incoming"] }}
      />

      <span
        className="ml-auto block h-5 w-2/3 rounded-md"
        style={{ backgroundColor: accent }}
      />
    </span>
  );
});

function ThemeOption({ id, option, selected, accent }) {
  return (
    <>
      <ThemePreview id={id} accent={accent} />

      <OptionLabel
        label={option.label}
        description={option.description}
        selected={selected}
      />
    </>
  );
}

function AccentOption({ option, selected }) {
  return (
    <>
      <span
        aria-hidden="true"
        className="mx-auto flex size-9 items-center justify-center rounded-full"
        style={{
          backgroundColor: option.color,
          color: option.foreground,
        }}
      >
        {selected && <Check size={20} />}
      </span>

      <span className="mt-2 block text-center text-xs text-foreground">
        {option.label}
      </span>
    </>
  );
}

function BubbleOption({ option, selected }) {
  return (
    <>
      <span
        aria-hidden="true"
        className="block bg-accent px-3 py-2 text-center text-sm text-accent-foreground"
        style={{ borderRadius: option.radius }}
      >
        Hello there!
      </span>

      <OptionLabel label={option.label} selected={selected} />
    </>
  );
}

const OPTION_COMPONENTS = {
  theme: ThemeOption,
  accent: AccentOption,
  bubbleShape: BubbleOption,
};

function OptionGrid({ group, name, value, accent, onChange }) {
  const Preview = OPTION_COMPONENTS[group.key];

  return (
    <fieldset className={`grid ${group.gridClass}`}>
      <legend className="sr-only">{group.legend}</legend>

      {group.options.map(([key, option]) => {
        const selected = value === key;

        return (
          <OptionCard
            key={key}
            name={name}
            value={key}
            selected={selected}
            onChange={onChange}
          >
            <Preview
              id={key}
              option={option}
              selected={selected}
              accent={accent}
            />
          </OptionCard>
        );
      })}
    </fieldset>
  );
}

/* -------------------- FONT SIZE -------------------- */

function FontSizeControl({ id, value, onChange }) {
  const { MIN, MAX, STEP } = MESSAGE_FONT_SIZE;

  return (
    <>
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-sm text-muted">
          Text size
        </label>

        <span className="font-mono text-sm text-foreground">
          {value}px
        </span>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Decrease message font size"
          className={BUTTON_CLASS}
          disabled={value <= MIN}
          onClick={() => onChange(Math.max(MIN, value - STEP))}
        >
          <Minus size={17} aria-hidden="true" />
        </button>

        <input
          id={id}
          type="range"
          min={MIN}
          max={MAX}
          step={STEP}
          value={value}
          aria-valuetext={`${value} pixels`}
          onChange={(event) => onChange(Number(event.target.value))}
          className="min-w-0 flex-1 accent-accent"
        />

        <button
          type="button"
          aria-label="Increase message font size"
          className={BUTTON_CLASS}
          disabled={value >= MAX}
          onClick={() => onChange(Math.min(MAX, value + STEP))}
        >
          <Plus size={17} aria-hidden="true" />
        </button>
      </div>
    </>
  );
}

/* -------------------- LIVE MESSAGE PREVIEW -------------------- */

function PreviewBubble({ children, time, outgoing = false }) {
  return (
    <div className={`flex ${outgoing ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-message px-3 py-2 ${
          outgoing
            ? "bg-bubble-outgoing text-bubble-outgoing-foreground"
            : "bg-bubble-incoming text-foreground"
        }`}
      >
        <p className="text-message leading-relaxed">
          {children}
        </p>

        <div
          className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
            outgoing ? "" : "text-muted"
          }`}
        >
          {time}
          {outgoing && <CheckCheck size={13} aria-hidden="true" />}
        </div>
      </div>
    </div>
  );
}

const MessagePreview = memo(function MessagePreview() {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-background">
      <div className="flex items-center gap-3 border-b border-border bg-surface p-3">
        <div className="flex size-9 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <UserRound size={19} aria-hidden="true" />
        </div>

        <div>
          <p className="text-sm font-semibold text-foreground">
            Example conversation
          </p>

          <p className="text-xs text-muted">Online</p>
        </div>
      </div>

      <div className="space-y-3 p-4">
        <p className="text-center text-xs text-muted">Today</p>

        <PreviewBubble time="10:30 AM">
          How do the new appearance settings look?
        </PreviewBubble>

        <PreviewBubble time="10:31 AM" outgoing>
          Much better! I can customise my messages now.
        </PreviewBubble>
      </div>

      <div
        aria-hidden="true"
        className="flex items-center gap-2 border-t border-border bg-surface p-3"
      >
        <Paperclip size={18} className="text-muted" />

        <div className="min-w-0 flex-1 rounded-lg border border-border bg-input px-3 py-2 text-sm text-muted">
          Type a message...
        </div>

        <div className="rounded-lg bg-accent p-2 text-accent-foreground">
          <Send size={18} />
        </div>
      </div>
    </div>
  );
});

/* -------------------- APPEARANCE SETTINGS -------------------- */

export default function AppearanceSettings() {
  const id = useId();

  const {
    theme,
    accent,
    messageFontSize,
    bubbleShape,
    hasHydrated,
    updateAppearance,
    reset,
  } = useAppearanceStore(
    useShallow((state) => ({
      theme: state.theme,
      accent: state.accent,
      messageFontSize: state.messageFontSize,
      bubbleShape: state.bubbleShape,
      hasHydrated: state.hasHydrated,
      updateAppearance: state.updateAppearance,
      reset: state.reset,
    }))
  );

  const preferences = {
    theme,
    accent,
    messageFontSize,
    bubbleShape,
  };

  function update(key, value) {
    updateAppearance({ [key]: value });
  }

  if (!hasHydrated) {
    return (
      <p role="status" className="p-4 text-sm text-muted">
        Loading appearance preferences...
      </p>
    );
  }

  const accentColor = ACCENT_COLORS[accent].color;
  const isDefault = isDefaultAppearance(preferences);

  return (
    <section className="min-w-0 space-y-6 rounded-xl border border-border bg-surface p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Palette size={22} className="mt-1 text-subtle" aria-hidden="true" />

          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Appearance
            </h2>

            <p className="text-sm text-muted">
              Personalise your Messenger experience.
            </p>
          </div>
        </div>

        <ResetButton all disabled={isDefault} onClick={reset} />
      </header>

      {GROUPS.map((group) => {
        const { key, title, description } = group;
        const value = preferences[key];

        return (
          <div key={key} className="space-y-6">
            <SettingsGroup
              title={title}
              description={description}
              isDefault={value === DEFAULT_APPEARANCE[key]}
              onReset={() => update(key, DEFAULT_APPEARANCE[key])}
            >
              {key === "messageFontSize" ? (
                <FontSizeControl
                  id={`${id}-font`}
                  value={value}
                  onChange={(next) => update(key, next)}
                />
              ) : (
                <OptionGrid
                  group={group}
                  name={`${id}-${key}`}
                  value={value}
                  accent={accentColor}
                  onChange={(next) => update(key, next)}
                />
              )}
            </SettingsGroup>

            <hr className="border-border" />
          </div>
        );
      })}

      <section className="space-y-3">
        <h3 className="font-semibold text-foreground">
          Live preview
        </h3>

        <MessagePreview />
      </section>

      <p className="text-xs text-muted">
        Appearance preferences are saved locally on this device.
      </p>
    </section>
  );
}