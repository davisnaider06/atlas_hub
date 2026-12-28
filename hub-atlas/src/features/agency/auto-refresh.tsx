"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Os agentes gravam a qualquer hora: relê os dados enquanto a aba está visível. */
export function AutoRefresh({ segundos = 30 }: { segundos?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, segundos * 1000);
    return () => clearInterval(id);
  }, [router, segundos]);
  return null;
}
