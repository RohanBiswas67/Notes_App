import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

/** Returns the current session or throws a 401 response */
export async function requireSession() {
  const session = await auth();
  if (!session?.user) {
    throw NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return session;
}

/** Returns the session only if the user is admin, otherwise throws 403 */
export async function requireAdmin() {
  const session = await auth();
  if (!session?.user) {
    throw NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "admin") {
    throw NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return session;
}
