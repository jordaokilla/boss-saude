import { Suspense } from "react";
import { PaginaPessoas } from "@/components/ecras/Pessoas";

export const metadata = { title: "Pessoas" };

export default function Page() {
  return (
    <Suspense>
      <PaginaPessoas />
    </Suspense>
  );
}
