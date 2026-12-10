import { redirect } from "next/navigation";
import { toSearchParams } from "@/lib/params";

/** Legacy → unified /monitor */
export default async function DepartmentRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = toSearchParams(await searchParams);
  redirect(`/monitor?${sp.toString()}`);
}
