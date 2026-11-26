import { Suspense } from "react";
import { DocumentoPublico } from "@/components/ecras/DocumentoPublico";

// Página pública, aberta pelo QR de uma receita, de um atestado ou de um pedido de exames: fica fora dos
// motores de busca.
export const metadata = { title: "Confirmar documento", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense>
      <DocumentoPublico />
    </Suspense>
  );
}
