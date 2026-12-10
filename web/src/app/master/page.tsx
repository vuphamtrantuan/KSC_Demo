import { redirect } from "next/navigation";

/** Legacy → Danh mục */
export default async function MasterRedirect() {
  redirect("/catalog");
}
