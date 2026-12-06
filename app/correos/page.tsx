import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import MailboxPanel from "./mailbox-panel";

export const dynamic = "force-dynamic";

export default async function CorreosPage({
  searchParams,
}: {
  searchParams: Promise<{ cliente?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  if (session.role === "admin") {
    const id = Number.parseInt((await searchParams).cliente ?? "", 10);
    if (!Number.isFinite(id)) redirect("/admin");
    return <MailboxPanel clientId={id} isAdmin />;
  }
  return <MailboxPanel isAdmin={false} />;
}
