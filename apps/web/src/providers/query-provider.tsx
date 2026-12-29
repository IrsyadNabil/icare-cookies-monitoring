'use client';

import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AUTH_ME_QUERY_KEY } from '@/features/auth/hooks/use-auth';
import { ApiError, onUnauthorized } from '@/lib/api-client';

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            // Error 4xx tidak akan membaik dengan diulang.
            retry: (failureCount, error) =>
              !(error instanceof ApiError && error.status >= 400 && error.status < 500) &&
              failureCount < 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  // Sesi berakhir di tengah pemakaian: AuthGuard akan mengarahkan ke login.
  useEffect(
    () =>
      onUnauthorized(() => {
        void queryClient.cancelQueries();
        queryClient.clear();
        queryClient.setQueryData(AUTH_ME_QUERY_KEY, null);
      }),
    [queryClient],
  );

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
