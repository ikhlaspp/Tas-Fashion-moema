import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";

export const requireAdmin = cache(async () => {
  const session = await auth();
  if (!session?.user?.id) redirect("/admin/login");
  return session;
});
