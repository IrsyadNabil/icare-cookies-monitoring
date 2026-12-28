'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginInput } from '@cookies/shared';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  User,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { AuthApiError } from '../api/auth.api';
import { useLoginMutation } from '../hooks/use-auth';

export function LoginForm({ redirectTo = '/' }: { redirectTo?: string }) {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const loginMutation = useLoginMutation();

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: '',
      password: '',
    },
  });

  const errorMessage = (() => {
    const err = loginMutation.error;
    if (!err) return null;
    if (err instanceof AuthApiError) {
      return err.message;
    }
    if (err instanceof TypeError) {
      return 'Tidak dapat terhubung ke server. Pastikan server API sedang berjalan.';
    }
    return err instanceof Error
      ? err.message
      : 'Gagal masuk. Silakan coba lagi.';
  })();

  const onSubmit = (values: LoginInput) => {
    loginMutation.mutate(values, {
      onSuccess: () => {
        router.replace(redirectTo);
      },
      onError: (err) => {
        if (err instanceof AuthApiError && err.fieldErrors) {
          if (err.fieldErrors.username?.[0]) {
            form.setError('username', { message: err.fieldErrors.username[0] });
          }
          if (err.fieldErrors.password?.[0]) {
            form.setError('password', { message: err.fieldErrors.password[0] });
          }
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      {errorMessage && (
        <Alert variant="destructive" className="rounded-xl">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-5"
          noValidate
        >
          <FormField
            control={form.control}
            name="username"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-[16px] font-semibold text-[#13261D]">
                  Nama pengguna
                </FormLabel>
                <div className="relative">
                  <User
                    className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#73847B]"
                    aria-hidden="true"
                  />
                  <FormControl>
                    <Input
                      {...field}
                      type="text"
                      placeholder="Masukkan nama pengguna"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      disabled={loginMutation.isPending}
                      className="rounded-xl border-[#D5DFD9] bg-white pl-11 pr-4 text-[16px] text-[#13261D] placeholder:text-[#8A9A91] focus-visible:border-[#1F5E3F] focus-visible:ring-[#1F5E3F]/20"
                    />
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-[16px] font-semibold text-[#13261D]">
                  Kata sandi
                </FormLabel>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#73847B]"
                    aria-hidden="true"
                  />
                  <FormControl>
                    <Input
                      {...field}
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Masukkan kata sandi"
                      autoComplete="current-password"
                      disabled={loginMutation.isPending}
                      className="rounded-xl border-[#D5DFD9] bg-white pl-11 pr-13 text-[16px] text-[#13261D] placeholder:text-[#8A9A91] focus-visible:border-[#1F5E3F] focus-visible:ring-[#1F5E3F]/20"
                    />
                  </FormControl>
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword
                        ? 'Sembunyikan kata sandi'
                        : 'Tampilkan kata sandi'
                    }
                    aria-pressed={showPassword}
                    disabled={loginMutation.isPending}
                    className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[#6C7D74] transition-colors hover:bg-[#F1F5F2] hover:text-[#13261D] disabled:opacity-50"
                  >
                    {showPassword ? (
                      <EyeOff className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Eye className="h-5 w-5" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />

          <Button
            type="submit"
            disabled={loginMutation.isPending}
            className="mt-2 min-h-[48px] w-full rounded-full bg-[#155E3E] text-[16px] font-semibold text-white shadow-sm hover:bg-[#104A31] focus-visible:ring-[#155E3E]"
          >
            {loginMutation.isPending ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                Sedang masuk...
              </>
            ) : (
              <>
                <span>Masuk</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </>
            )}
          </Button>
        </form>
      </Form>
    </div>
  );
}
