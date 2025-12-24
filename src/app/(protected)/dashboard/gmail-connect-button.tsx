"use client";

import { useTransition } from "react";
import { disconnectGmail } from "@/actions/user";

export function GmailConnectButton({ connected }: { connected: boolean }) {
  const [isPending, startTransition] = useTransition();

  if (connected) {
    return (
      <button
        type="button"
        onClick={() => {
          startTransition(async () => {
            await disconnectGmail();
            window.location.reload();
          });
        }}
        disabled={isPending}
        className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
      >
        {isPending ? "Disconnecting..." : "Disconnect"}
      </button>
    );
  }

  return (
    <a
      href="/api/gmail/auth"
      className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
    >
      <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M20.283 10.356h-8.327v3.451h4.792c-.446 2.193-2.313 3.453-4.792 3.453a5.27 5.27 0 0 1-5.279-5.28 5.27 5.27 0 0 1 5.279-5.279c1.259 0 2.397.447 3.29 1.178l2.6-2.599c-1.584-1.381-3.615-2.233-5.89-2.233a8.908 8.908 0 0 0-8.934 8.934 8.907 8.907 0 0 0 8.934 8.934c4.467 0 8.529-3.249 8.529-8.934 0-.528-.081-1.097-.202-1.625z"
        />
      </svg>
      Connect Gmail
    </a>
  );
}
