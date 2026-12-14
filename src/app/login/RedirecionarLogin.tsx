"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function RedirecionarLogin() {
  const router = useRouter();

  useEffect(() => {
    const pedido = new URLSearchParams(window.location.search).get("next") ?? "";
    const seguro =
      pedido.startsWith("/") &&
      !pedido.startsWith("//") &&
      !pedido.startsWith("/login")
        ? pedido
        : "/dashboard";

    router.replace(seguro);
  }, [router]);

  return null;
}
