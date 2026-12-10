import { redirect } from "next/navigation";
import { toSearchParams } from "@/lib/params";

/** Standalone submit screen retired — evidence is filed from Công việc ngày. */
export default async function SubmitRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = toSearchParams(await searchParams);
  sp.delete("focus");
  redirect(`/monitor?${sp.toString()}`);
}
