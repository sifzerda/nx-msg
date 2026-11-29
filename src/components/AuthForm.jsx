"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import {
  logout,
  notifySessionChange,
  redirectAfterAuth,
} from "@/lib/logout";

const MIN_PASSWORD_LENGTH = 6;
const INPUT_CLASS = "w-full rounded-lg border border-gray-700 bg-gray-800 p-3 text-white outline-none focus:border-blue-500 disabled:opacity-50";
const SUCCESS_CLASS = "rounded-lg border border-green-500/20 bg-green-500/10 p-3 text-sm text-green-400";
const RECOVERY_SUCCESS = "If an account exists for this email address, you will receive a password recovery link. Please check your inbox and spam folder.";
const INVALID_RECOVERY = "Your recovery session is invalid or has expired. Please request a new recovery link.";

const FORM_CONFIG = {
  login: {
    title: "Welcome Back",
    submit: "Log In",
    loading: "Logging in...",
    fields: ["email", "password"],
    alternate: [
      "Don't have an account?",
      "/register",
      "Register",
    ],
  },

  register: {
    title: "Create Account",
    submit: "Register",
    loading: "Creating account...",
    fields: ["email", "password", "confirmPassword"],
    alternate: [
      "Already registered?",
      "/login",
      "Log in",
    ],
  },

  forgot: {
    title: "Forgot Password",
    description:
      "Enter your email address to receive a password recovery link.",
    submit: "Send Recovery Email",
    loading: "Sending email...",
    fields: ["email"],
    alternate: [
      "Remember your password?",
      "/login",
      "Log in",
    ],
  },

  reset: {
    title: "Reset Password",
    description: "Choose a new password for your account.",
    submit: "Update Password",
    loading: "Updating password...",
    fields: ["password", "confirmPassword"],
    alternate: [
      "Need another recovery link?",
      "/forgot-password",
      "Request one",
    ],
  },
};

/* -------------------- VALIDATION -------------------- */

function getCredentials(form) {
  const data = new FormData(form);

  return {
    email: String(data.get("email") ?? "").trim(),
    password: String(data.get("password") ?? ""),
    confirmPassword: String(data.get("confirmPassword") ?? ""),
  };
}

function validateCredentials(fields, credentials, passwordUpdated) {
  if (passwordUpdated) return "";

  const { email, password, confirmPassword } = credentials;

  if (fields.includes("email") && !email) {
    return "Email address is required.";
  }

  if (fields.includes("password") && !password) {
    return "Password is required.";
  }

  if (fields.includes("confirmPassword")) {
    if (password.length < MIN_PASSWORD_LENGTH) {
      return `Password must contain at least ${MIN_PASSWORD_LENGTH} characters.`;
    }

    if (password !== confirmPassword) {
      return "Passwords do not match.";
    }
  }

  return "";
}

/* -------------------- AUTH OPERATIONS -------------------- */

async function requestRecovery(auth, email) {
  const { error } = await auth.resetPasswordForEmail(email, {
    redirectTo: new URL(
      "/auth/confirm",
      window.location.origin
    ).href,
  });

  if (!error) return;

  if (error.status === 429) {
    throw new Error(
      "Too many recovery requests. Please try again later."
    );
  }

  if (error.code !== "user_not_found") {
    throw new Error(
      "Unable to process the recovery request. Please try again later."
    );
  }
}

async function updatePassword(auth, password, recoveryUserId) {
  const { data, error } = await auth.getUser();

  if (
    error ||
    !data?.user ||
    data.user.id !== recoveryUserId
  ) {
    throw new Error(INVALID_RECOVERY);
  }

  const { error: updateError } = await auth.updateUser({
    password,
  });

  if (updateError) throw updateError;
}

async function authenticate(auth, mode, credentials) {
  const { email, password } = credentials;
  const isRegister = mode === "register";

  const { data, error } = isRegister
    ? await auth.signUp({ email, password })
    : await auth.signInWithPassword({ email, password });

  if (error) throw error;

  if (!isRegister && !data?.session) {
    throw new Error(
      "Unable to establish an authenticated session."
    );
  }

  if (data?.session) {
    notifySessionChange();
    return "/messages";
  }

  return "/login?registered=true";
}

/* -------------------- SHARED UI -------------------- */

function AuthInput({ name, mode }) {
  const isEmail = name === "email";
  const isConfirm = name === "confirmPassword";
  const isNewPassword = mode !== "login";

  const label = isEmail
    ? "Email address"
    : isConfirm
      ? "Confirm password"
      : mode === "reset"
        ? "New password"
        : "Password";

  return (
    <div className="space-y-2">
      <label htmlFor={name} className="text-sm text-gray-300">
        {label}
      </label>

      <input
        id={name}
        name={name}
        type={isEmail ? "email" : "password"}
        placeholder={label}
        autoComplete={
          isEmail
            ? "email"
            : isNewPassword
              ? "new-password"
              : "current-password"
        }
        minLength={
          !isEmail && isNewPassword
            ? MIN_PASSWORD_LENGTH
            : undefined
        }
        required
        className={INPUT_CLASS}
      />
    </div>
  );
}

function StatusMessage({ children, error = false }) {
  if (!children) return null;

  return (
    <p
      role={error ? "alert" : "status"}
      className={error ? "text-sm text-red-400" : SUCCESS_CLASS}
    >
      {children}
    </p>
  );
}

function AuthLink({ href, children }) {
  return (
    <Link
      href={href}
      prefetch={false}
      className="text-blue-400 hover:underline"
    >
      {children}
    </Link>
  );
}

/* -------------------- AUTH FORM -------------------- */

export default function AuthForm({
  mode = "login",
  registered = false,
  passwordReset = false,
  recoveryError = false,
  recoveryUserId = null,
}) {
  const config = FORM_CONFIG[mode];
  const [alternateText, alternateHref, alternateLabel] =
    config.alternate;

  const submittingRef = useRef(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [passwordUpdated, setPasswordUpdated] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    if (submittingRef.current) return;

    const credentials = getCredentials(event.currentTarget);

    setSuccess("");

    const validationError = validateCredentials(
      config.fields,
      credentials,
      passwordUpdated
    );

    setError(validationError);

    if (validationError) return;

    submittingRef.current = true;
    setLoading(true);

    let navigating = false;

    try {
      let destination;

      if (mode === "reset" && passwordUpdated) {
        await logout();
        destination = "/login?passwordReset=true";
      } else {
        const { auth } = createClient();

        if (mode === "forgot") {
          await requestRecovery(auth, credentials.email);
          setSuccess(RECOVERY_SUCCESS);
          return;
        }

        if (mode === "reset") {
          await updatePassword(
            auth,
            credentials.password,
            recoveryUserId
          );

          setPasswordUpdated(true);

          await logout();
          destination = "/login?passwordReset=true";
        } else {
          destination = await authenticate(auth, mode, credentials);
        }
      }

      redirectAfterAuth(destination);
      navigating = true;
    } catch (error) {
      setError(
        error?.message ||
          "Authentication failed. Please try again."
      );
    } finally {
      if (!navigating) {
        submittingRef.current = false;
        setLoading(false);
      }
    }
  }

  const submitLabel = loading
    ? config.loading
    : passwordUpdated
      ? "Return to login"
      : config.submit;

  return (
    <div className="flex h-full min-h-0 items-center justify-center overflow-y-auto bg-gray-950 px-4 py-6">
      <form
        onSubmit={handleSubmit}
        aria-busy={loading}
        className="my-auto w-full max-w-md space-y-5 rounded-2xl border border-gray-800 bg-gray-900 p-6 sm:p-8"
      >
        <h1 className="text-center text-3xl font-bold text-white">
          {config.title}
        </h1>

        {config.description && (
          <p className="text-center text-sm leading-relaxed text-gray-400">
            {config.description}
          </p>
        )}

        {mode === "login" && registered && (
          <StatusMessage>
            Registration submitted. Check your email for a
            confirmation link before logging in.
          </StatusMessage>
        )}

        {mode === "login" && passwordReset && (
          <StatusMessage>
            Your password has been updated successfully.
            Log in using your new password.
          </StatusMessage>
        )}

        {mode === "forgot" && recoveryError && (
          <StatusMessage error>
            The recovery link is invalid or has expired.
            Please request a new one.
          </StatusMessage>
        )}

        <StatusMessage>{success}</StatusMessage>

        {passwordUpdated ? (
          <StatusMessage>
            Password updated. Finish signing out before
            logging in again.
          </StatusMessage>
        ) : (
          <fieldset disabled={loading} className="min-w-0 space-y-4">
            {config.fields.map((name) => (
              <AuthInput key={name} name={name} mode={mode} />
            ))}

            {mode === "login" && (
              <div className="flex justify-end">
                <AuthLink href="/forgot-password">
                  Forgot password?
                </AuthLink>
              </div>
            )}
          </fieldset>
        )}

        <StatusMessage error>{error}</StatusMessage>

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 p-3 font-semibold text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading && (
            <LoaderCircle
              size={18}
              className="animate-spin"
              aria-hidden="true"
            />
          )}

          {submitLabel}
        </button>

        <p className="text-center text-sm text-gray-400">
          {alternateText}{" "}
          <AuthLink href={alternateHref}>
            {alternateLabel}
          </AuthLink>
        </p>
      </form>
    </div>
  );
}