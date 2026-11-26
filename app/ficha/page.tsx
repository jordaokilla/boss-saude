import { Suspense } from "react";
import { PaginaFicha } from "@/components/ecras/Ficha";

export const metadata = { title: "Ficha de saúde" };

export default function Page() {
  return (
    <Suspense>
      <PaginaFicha />
    </Suspense>
  );
}
