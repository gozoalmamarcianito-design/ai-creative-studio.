import { Suspense } from "react";
import { ForgotForm } from "@/components/layout/auth-forms";

export const metadata = { title: "Recuperar contraseña" };

export default function Page() {
  return (
    <Suspense>
      <ForgotForm />
    </Suspense>
  );
}
