import React, { ReactNode } from "react";
import { ToastProvider } from "@/components/ui/toast"; // Adjust the path accordingly

interface ProvidersProps {
  children: ReactNode;
}

export function Providers({ children }: ProvidersProps) {
  return <ToastProvider>{children}</ToastProvider>;
}
