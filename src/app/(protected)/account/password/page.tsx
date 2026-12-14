import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { NewPasswordForm } from "@/components/auth/password-forms";
export const metadata = { title: "Change password" };
export default async function PasswordPage() {
  if (!(await getCurrentUser())) redirect("/login?next=%2Faccount%2Fpassword");
  return <><PageHeader eyebrow="YOUR WORKSPACE" title="Change password" description="Choose a new password for your account." /><NewPasswordForm /></>;
}
