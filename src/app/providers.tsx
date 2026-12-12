"use client";

import { SessionProvider } from "next-auth/react";
import { SWRConfig } from "swr";

import { apiFetcher } from "@/lib/fetcher";

export default function Providers({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SessionProvider>
      <SWRConfig
        value={{
          fetcher: apiFetcher,
          dedupingInterval: 5000,
          errorRetryCount: 2,
        }}
      >
        {children}
      </SWRConfig>
    </SessionProvider>
  );
}
