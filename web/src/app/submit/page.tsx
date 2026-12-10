import { redirect } from "next/navigation";

/** Standalone submit screen retired — evidence is filed from Công việc ngày. */
export default async function SubmitRedirect() {
  redirect("/monitor");
}
