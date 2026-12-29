'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getMeApi, loginApi, logoutApi } from '../api/auth.api';

export const AUTH_ME_QUERY_KEY = ['auth', 'me'] as const;

export function useSessionQuery() {
  return useQuery({
    queryKey: AUTH_ME_QUERY_KEY,
    queryFn: getMeApi,
    retry: false,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
}

export function useLoginMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: loginApi,
    onSuccess: (data) => {
      queryClient.clear();
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, data.user);
    },
  });
}

export function useLogoutMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: logoutApi,
    onSuccess: () => {
      void queryClient.cancelQueries();
      queryClient.clear();
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, null);
    },
  });
}
