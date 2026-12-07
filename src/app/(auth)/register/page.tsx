import { Suspense } from "react";
import { RegisterForm } from "@/components/layout/auth-forms";

export const metadata = { title: "Crear cuenta" };

export default function Page() {
  return (
    <Suspense>
      <RegisterForm />
    </Suspense>
  );
}
