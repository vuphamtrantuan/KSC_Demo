import { redirect } from "next/navigation";
import { toSearchParams } from "@/lib/params";

/** Legacy → unified /monitor */
export default async function EmployeeRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = toSearchParams(await searchParams);
  redirect(`/monitor?${sp.toString()}`);
}
