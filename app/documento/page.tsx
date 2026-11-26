import { Suspense } from "react";
import { PaginaDocumento } from "@/components/ecras/DocumentoImprimir";

export const metadata = { title: "Documento" };

export default function Page() {
  return (
    <Suspense>
      <PaginaDocumento />
    </Suspense>
  );
}
