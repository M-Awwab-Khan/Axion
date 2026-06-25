import { auth } from "@axion/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import Dashboard from "./dashboard";

export const metadata = {
  title: "Dashboard | Axion",
};

export default async function DashboardPage() {
  // const session = await auth.api.getSession({
  //   headers: await headers(),
  // });

  // if (!session?.user) {
  //   redirect("/login");
  // }

  return (
    <Dashboard
      // userName={session.user.name ?? session.user.email}
      // userEmail={session.user.email}
      userName={"Awwab"}
      userEmail={"mawwakhank2006@gmail.com"}
    />
  );
}
