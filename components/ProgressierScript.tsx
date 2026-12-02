"use client";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { PROGRESSIER } from "@/lib/config";

/**
 * O script do Progressier (notificações e «instalar a aplicação») é só para a equipa: nas páginas que as pessoas abrem
 * pelo QR («a sua vez» e a confirmação de um documento) não aparece nada do Progressier.
 */
export function ProgressierScript() {
  const caminho = usePathname();
  if (!PROGRESSIER || caminho.startsWith("/vez") || caminho === "/d" || caminho.startsWith("/d/")) return null;
  return <Script src={PROGRESSIER.script} strategy="afterInteractive" />;
}
