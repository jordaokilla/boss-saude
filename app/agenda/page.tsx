import { Suspense } from "react";
import { PaginaAgenda } from "@/components/ecras/Agenda";

export const metadata = { title: "Agenda" };

export default function Page() {
  return (
    <Suspense>
      <PaginaAgenda />
    </Suspense>
  );
}
