import { redirect } from "next/navigation";
import { toSearchParams } from "@/lib/params";

/** Legacy /quality removed — redirect to import. */
export default async function QualityRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = toSearchParams(await searchParams);
  redirect(`/import?${sp.toString()}`);
}
