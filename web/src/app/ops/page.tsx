import { redirect } from "next/navigation";
import { toSearchParams } from "@/lib/params";

/** Legacy ops page → Nhật ký */
export default async function OpsRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = toSearchParams(await searchParams);
  redirect(`/audit?${sp.toString()}`);
}
