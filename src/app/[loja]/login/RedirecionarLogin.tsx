"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// O formulário de login é desenhado pelo GuardaLogin. Quem já está autenticado segue para o sistema.
export default function RedirecionarLogin() {
  const router = useRouter();

  useEffect(() => {
    const pedido = new URLSearchParams(window.location.search).get("next") ?? "";
    const seguro =
      pedido.startsWith("/") &&
      !pedido.startsWith("//") &&
      !pedido.startsWith("/login") &&
      !/^\/[a-z0-9-]+\/login/.test(pedido)
        ? pedido
        : "/dashboard";

    router.replace(seguro);
  }, [router]);

  return null;
}
