// src/app/manifest.js

export default function manifest() {
  return {
    id: "/",
    name: "Next Messenger",
    short_name: "NXT-MSG",
    description: "Real-time messaging, conversations and contacts.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#111827",
    theme_color: "#111827",
    orientation: "any",
    categories: ["social", "communication"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
    shortcuts: [
      {
        name: "Messages",
        short_name: "Messages",
        url: "/messages",
      },
      {
        name: "Contacts",
        short_name: "Contacts",
        url: "/contacts",
      },
    ],
  };
}