import { Suspense } from "react";
import { PaginaAtendimento } from "@/components/ecras/Atendimento";

export const metadata = { title: "Atendimento" };

export default function Page() {
  return (
    <Suspense>
      <PaginaAtendimento />
    </Suspense>
  );
}
