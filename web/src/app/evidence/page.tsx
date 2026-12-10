import { redirect } from "next/navigation";
import { toSearchParams } from "@/lib/params";

/** Legacy path → Hàng đợi duyệt */
export default async function EvidenceRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = toSearchParams(await searchParams);
  redirect(`/queue?${sp.toString()}`);
}
