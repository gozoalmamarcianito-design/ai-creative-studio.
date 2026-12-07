import { Suspense } from "react";
import { LoginForm } from "@/components/layout/auth-forms";

export const metadata = { title: "Iniciar sesión" };

export default function Page() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
