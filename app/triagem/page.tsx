import { Suspense } from "react";
import { PaginaTriagem } from "@/components/ecras/Triagem";

export const metadata = { title: "Triagem" };

export default function Page() {
  return (
    <Suspense>
      <PaginaTriagem />
    </Suspense>
  );
}
