import { Suspense } from "react";
import { PaginaPessoa } from "@/components/ecras/Pessoa";

export const metadata = { title: "Perfil" };

export default function Page() {
  return (
    <Suspense>
      <PaginaPessoa />
    </Suspense>
  );
}
