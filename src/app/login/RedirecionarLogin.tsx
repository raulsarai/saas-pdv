"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { carregarSessaoAsync } from "../lib/autenticacao";

export default function RedirecionarLogin() {
  const router = useRouter();

  useEffect(() => {
    const pedido = new URLSearchParams(window.location.search).get("next") ?? "";
    const seguro =
      pedido.startsWith("/") &&
      !pedido.startsWith("//") &&
      !pedido.startsWith("/login")
        ? pedido
        : "";

    if (seguro) {
      router.replace(seguro);
      return;
    }

    carregarSessaoAsync().then((sessao) => {
      router.replace(sessao?.plataforma ? "/admin" : "/dashboard");
    });
  }, [router]);

  return null;
}
