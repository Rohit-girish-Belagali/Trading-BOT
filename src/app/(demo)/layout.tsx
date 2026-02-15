"use client";
import AdminPanelLayout from "@/components/admin-panel/admin-panel-layout";
import Cookies from "js-cookie";
import { useMemo } from "react";
import jwt from "jsonwebtoken";
import { useRouter } from "next/navigation";
export default function DemoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const isAuthenticated = useMemo(() => {
    // const token = Cookies.get("auth"); // Replace "auth" with your actual cookie name
    // return token && jwt.verify(token, process.env.NEXT_PUBLIC_JWT_SECRET);
    if (localStorage.getItem("verified") === "true") {
      return true;
    } else {
      return false;
    }
  }, []);

  if (!isAuthenticated) {
    // Redirect to login page or show an error message
    router.push("/");
  }

  return (
    <AdminPanelLayout>
      <div className="p-10">{children}</div>
    </AdminPanelLayout>
  );
}
