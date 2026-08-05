import { AppShell } from "@/components/app-shell";
import { requireSession } from "@/lib/auth/session";

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  return <AppShell username={session.username}>{children}</AppShell>;
}
