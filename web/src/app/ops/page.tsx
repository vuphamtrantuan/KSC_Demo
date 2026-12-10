import { redirect } from "next/navigation";

/** Legacy ops page → Nhật ký */
export default async function OpsRedirect() {
  redirect("/audit");
}
