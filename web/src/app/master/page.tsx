import { redirect } from "next/navigation";
import { toSearchParams } from "@/lib/params";

/** Legacy → Danh mục */
export default async function MasterRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = toSearchParams(await searchParams);
  redirect(`/catalog?${sp.toString()}`);
}
