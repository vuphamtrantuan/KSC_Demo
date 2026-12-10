import { redirect } from "next/navigation";

/** Legacy → unified /monitor */
export default async function EmployeeRedirect() {
  redirect("/monitor");
}