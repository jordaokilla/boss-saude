"use client";
import { useEffect, useState } from "react";

/** Um código QR de um endereço (para «a sua vez» e para os documentos). */
export function QR({ texto, tamanho = 180, alt }: { texto: string; tamanho?: number; alt: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    import("qrcode")
      .then((q) => q.toDataURL(texto, { margin: 1, width: tamanho * 2, errorCorrectionLevel: "M" }))
      .then((url) => vivo && setSrc(url))
      .catch(() => vivo && setSrc(null));
    return () => {
      vivo = false;
    };
  }, [texto, tamanho]);
  if (!src) return <div className="rounded-xl bg-divider" style={{ width: tamanho, height: tamanho }} role="img" aria-label={alt} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} width={tamanho} height={tamanho} alt={alt} className="rounded-xl bg-white p-1" />;
}
