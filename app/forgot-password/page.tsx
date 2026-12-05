import type { Metadata } from "next";
import Link from "next/link";
import { AuthFoot, AuthShell } from "@/components/auth/auth-shell";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { NO_INDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Reset password — Mogplex",
  description: "Request a password reset link for your Mogplex account.",
  robots: NO_INDEX_ROBOTS,
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your account email and we'll send you a reset link."
      signedInEmail={null}
      foot={
        <AuthFoot>
          Remembered it? <Link href="/login">Sign in</Link>
        </AuthFoot>
      }
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
