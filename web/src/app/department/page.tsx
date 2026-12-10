import { redirect } from "next/navigation";

/** Legacy → unified /monitor */
export default async function DepartmentRedirect() {
  redirect("/monitor");
}
