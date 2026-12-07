import { Suspense } from "react";
import { ResetForm } from "@/components/layout/auth-forms";

export const metadata = { title: "Nueva contraseña" };

export default function Page() {
  return (
    <Suspense>
      <ResetForm />
    </Suspense>
  );
}
