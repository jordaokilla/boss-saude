import { Suspense } from "react";
import { Vez } from "@/components/ecras/Vez";

// Página pública, aberta pelo QR que a recepção mostra à chegada: fica fora dos motores de busca.
export const metadata = { title: "A sua vez", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense>
      <Vez />
    </Suspense>
  );
}
