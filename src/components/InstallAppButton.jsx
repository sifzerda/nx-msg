// src/components/InstallAppButton.jsx

"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";

export default function InstallAppButton() {
  const [installPrompt, setInstallPrompt] = useState(null);

  /* -------------------- INSTALLATION DETECTION -------------------- */

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)");

    if (standalone.matches || navigator.standalone === true) return;

    function handleBeforeInstall(event) {
      event.preventDefault();
      setInstallPrompt(event);
    }

    function handleInstalled() {
      setInstallPrompt(null);
    }

    function handleDisplayChange(event) {
      if (event.matches) setInstallPrompt(null);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    standalone.addEventListener("change", handleDisplayChange);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
      standalone.removeEventListener("change", handleDisplayChange);
    };
  }, []);

  /* -------------------- INSTALL APPLICATION -------------------- */

  async function handleInstall() {
    if (!installPrompt) return;

    const prompt = installPrompt;

    setInstallPrompt(null);

    try {
      await prompt.prompt();

      const { outcome } = await prompt.userChoice;

      if (outcome === "accepted") {
        console.log("Messenger installation accepted.");
      }
    } catch (error) {
      console.error("Unable to install Messenger:", error);
    }
  }

  /* -------------------- RENDER -------------------- */

  if (!installPrompt) return null;

  return (
    <button
      type="button"
      onClick={handleInstall}
      aria-label="Install Messenger"
      title="Install Messenger"
      className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-gray-700 bg-gray-800 px-2.5 py-1 text-xs font-medium text-gray-300 transition-colors hover:border-blue-500 hover:bg-blue-600 hover:text-white"
    >
      <Download size={14} />
      <span className="hidden sm:inline">Install App</span>
    </button>
  );
}