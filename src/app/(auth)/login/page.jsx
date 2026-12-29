"use client";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ArrowRight, Mail, User, PlayCircle, Info } from "lucide-react";
import AuthLayout, { AuthActions } from "@/components/auth/AuthLayout";
import { useAuthActions } from "@/components/auth/useAuthActions";
import { Field, PasswordInput, TextInput, Checkbox } from "@/components/forms/fields";
import { Button } from "@/components/common";
import { ENV } from "@/config/env";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/config/appConfig";

const schema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
  remember: z.boolean(),
});

export default function LoginPage() {
  const { login, demoLogin, isLoading } = useAuthActions();
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "", remember: true },
  });

  const videos = () =>
    ENV.demoVideoUrl
      ? window.open(ENV.demoVideoUrl, "_blank", "noopener")
      : toast.info("No demo video has been configured yet. Set NEXT_PUBLIC_DEMO_VIDEO_URL in .env.local.");

  return (
    <AuthLayout
      mode="login"
      title="Welcome Back"
      subtitle="Sign in to your account."
      footer={
        <>
          Don&apos;t have an account yet?{" "}
          <Link href="/signup" className="font-semibold text-info">
            Create an account
          </Link>
        </>
      }
    >
      <form
        onSubmit={handleSubmit(login)}
        className="space-y-3 pb-4 [@media(max-height:720px)]:space-y-2 [@media(max-height:720px)]:pb-3"
        noValidate
      >
        <Field label="Email Address" required error={errors.email?.message}>
          <div className="relative">
            <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <TextInput
              className="pl-9"
              type="email"
              autoComplete="username"
              placeholder="admin@restaurant.demo"
              {...register("email")}
            />
          </div>
        </Field>

        <Field label="Password" required error={errors.password?.message}>
          <PasswordInput
            autoComplete="current-password"
            placeholder="Your password"
            {...register("password")}
          />
        </Field>

        <div className="flex items-center justify-between">
          <Checkbox label="Remember me" {...register("remember")} />
          <Link href="/forgot-password" className="text-[13px] font-medium text-info">
            Forgot password?
          </Link>
        </div>

        <AuthActions>
          <Button type="submit" loading={isLoading} className="w-full !py-2.5">
            Login <ArrowRight size={16} />
          </Button>

          {ENV.enableDemo && (
            <Button
              variant="success"
              icon={User}
              className="w-full !py-2.5"
              onClick={demoLogin}
              disabled={isLoading}
            >
              Demo Login
            </Button>
          )}

          <Button variant="danger" icon={PlayCircle} className="w-full !py-2.5" onClick={videos}>
            Demo Videos
          </Button>
        </AuthActions>

        {ENV.enableDemo && (
          <details className="rounded-lg border border-border bg-white/70 p-2.5 text-[13px]">
            <summary className="flex cursor-pointer items-center gap-1 font-medium">
              <Info size={14} /> Demo credentials (demonstration only)
            </summary>
            <p className="mt-2 text-muted">
              Password for all: <b>{DEMO_PASSWORD}</b>
            </p>
            <ul className="mt-1 space-y-1">
              {DEMO_ACCOUNTS.map((a) => (
                <li key={a.email}>
                  <button
                    type="button"
                    className="text-info hover:underline"
                    onClick={() => {
                      setValue("email", a.email);
                      setValue("password", DEMO_PASSWORD);
                    }}
                  >
                    {a.role}: {a.email}
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </form>
    </AuthLayout>
  );
}