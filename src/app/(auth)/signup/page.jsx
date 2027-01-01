"use client";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { PlayCircle, Monitor, Smartphone } from "lucide-react";
import AuthLayout, { AuthActions } from "@/components/auth/AuthLayout";
import { useAuthActions } from "@/components/auth/useAuthActions";
import { Field, PasswordInput, TextInput, Checkbox } from "@/components/forms/fields";
import { Button } from "@/components/common";
import { pkMobile, emailField, strongPassword } from "@/utils/validation";
import { ENV } from "@/config/env";

/**
 * Mirrors backend signupSchema (validations/index.js):
 * - restaurantName, ownerName, mobile, email, address, password  → required
 * - confirmPassword must match password
 * - terms must be true
 * Mobile: Pakistani pattern e.g. 03001234567
 */
const schema = z
  .object({
    restaurantName: z.string().trim().min(2, "Enter the restaurant name"),
    ownerName: z.string().trim().min(2, "Enter the owner's full name"),
    mobile: pkMobile, // required via pkMobile (same rules as backend Joi)
    email: emailField,
    address: z.string().trim().min(5, "Enter the restaurant address"),
    password: strongPassword, // at least as strict as backend min(8)
    confirm: z.string().min(1, "Confirm your password"),
    terms: z.literal(true, {
      errorMap: () => ({ message: "You must accept the terms" }),
    }),
  })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "Passwords do not match",
  });

export default function SignupPage() {
  const { signup, isLoading } = useAuthActions();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      restaurantName: "",
      ownerName: "",
      mobile: "",
      email: "",
      address: "",
      password: "",
      confirm: "",
      terms: false,
    },
  });

  const T = (name, label, props = {}) => (
    <Field label={label} required error={errors[name]?.message}>
      <TextInput {...props} {...register(name)} />
    </Field>
  );

  const videos = () =>
    ENV.demoVideoUrl
      ? window.open(ENV.demoVideoUrl, "_blank", "noopener")
      : toast.info("No demo video has been configured yet.");

  return (
    <AuthLayout
      mode="signup"
      title="Create Your Restaurant"
      subtitle="Create your restaurant account and start a free trial."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-info">
            Login
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(signup)} className="space-y-3" noValidate>
        {T("restaurantName", "Restaurant Name", {
          placeholder: "e.g. Spice Garden",
          autoComplete: "organization",
        })}
        {T("ownerName", "Owner Full Name", {
          placeholder: "e.g. Ahmed Khan",
          autoComplete: "name",
        })}

        <div className="grid gap-3 sm:grid-cols-2">
          {T("mobile", "Mobile Number", {
            inputMode: "tel",
            placeholder: "03001234567",
            autoComplete: "tel",
          })}
          {T("email", "Email Address", {
            type: "email",
            placeholder: "owner@restaurant.com",
            autoComplete: "email",
          })}
        </div>

        {T("address", "Restaurant Address", {
          placeholder: "Street, area, city",
          autoComplete: "street-address",
        })}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Password" required error={errors.password?.message}>
            <PasswordInput
              autoComplete="new-password"
              placeholder="Min. 8 characters"
              {...register("password")}
            />
          </Field>
          <Field label="Confirm Password" required error={errors.confirm?.message}>
            <PasswordInput
              autoComplete="new-password"
              placeholder="Repeat password"
              {...register("confirm")}
            />
          </Field>
        </div>

        <Field error={errors.terms?.message}>
          <Checkbox label="I accept the terms and conditions" {...register("terms")} />
        </Field>


        <AuthActions sticky>
          <Button type="submit" loading={isLoading} className="w-full !py-2.5">
            Create Account
          </Button>

          <Link href="/demo-videos">
            <Button
              type="button"
              variant="danger"
              icon={PlayCircle}
              className="w-full !py-2.5"
            >
              Demo Videos
            </Button>
          </Link>

          {/* Desktop + Mobile download buttons */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <a
              href="/downloads/foodzone.apk"
              download
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <Smartphone size={15} />
              Mobile App
            </a>
            <a
              href="/downloads/FoodZone-Setup-1.0.0.exe"
              download
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <Monitor size={15} />
              Windows App
            </a>
          </div>
        </AuthActions>
      </form>
    </AuthLayout>
  );
}