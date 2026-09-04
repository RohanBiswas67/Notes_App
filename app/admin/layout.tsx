import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { SessionProvider } from "next-auth/react";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  // The login page itself should render without auth
  // (middleware handles protection of non-login admin routes)
  // But we still wrap with SessionProvider for client components
  if (!session?.user) {
    // Allow rendering (middleware will redirect if needed)
    return <>{children}</>;
  }

  if (session.user.role !== "admin") {
    redirect("/admin/login");
  }

  return <SessionProvider session={session}>{children}</SessionProvider>;
}
