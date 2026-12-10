import { redirect } from "next/navigation";

/** Legacy path → Hàng đợi duyệt */
export default async function EvidenceRedirect() {
  redirect("/queue");
}
