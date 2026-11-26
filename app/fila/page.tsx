import { Suspense } from "react";
import { PaginaFila } from "@/components/ecras/Fila";

export const metadata = { title: "Fila" };

export default function Page() {
  return (
    <Suspense>
      <PaginaFila />
    </Suspense>
  );
}
