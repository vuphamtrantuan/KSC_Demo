import { redirect } from "next/navigation";

/** Legacy /quality removed — redirect to import. */
export default async function QualityRedirect() {
  redirect("/import");
}