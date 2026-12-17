// src/components/Footer.jsx

import Link from "next/link";
import InstallAppButton from "@/components/InstallAppButton";

const AUTHENTICATED_LINKS = [
  {
    href: "/messages",
    label: "Messages",
  },
  {
    href: "/contacts",
    label: "Contacts",
  },
];

const GUEST_LINKS = [
  {
    href: "/login",
    label: "Login",
  },
  {
    href: "/register",
    label: "Register",
  },
];

export default function Footer({ user = null }) {
  const links = user ? AUTHENTICATED_LINKS : GUEST_LINKS;

  return (
    <footer className="flex h-10 shrink-0 items-center justify-between gap-3 border-t border-gray-800 bg-gray-900 px-4 text-xs text-gray-400 md:px-6">

      {/* Copyright and installation */}

      <div className="flex min-w-0 items-center gap-3">
        <p className="shrink-0">
          © {new Date().getFullYear()} Messenger
        </p>

        <InstallAppButton />
      </div>

      {/* User and navigation */}

      <div className="flex min-w-0 items-center gap-4">
        {user && (
          <span className="hidden max-w-40 truncate text-gray-500 sm:inline">
            Logged in as {user.display_name || "User"}
          </span>
        )}

        <nav
          aria-label="Footer navigation"
          className="flex items-center gap-4"
        >
          {links.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              prefetch={false}
              className="transition hover:text-white"
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}