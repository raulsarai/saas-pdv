"use client";

import { useEffect, useState } from "react";

type Cliente = { id: string; nome: string; telefone: string; email: string };

export default function ListaClientes() {
  const [clientes, setClientes] = useState<Cliente[]>([]);

  useEffect(() => {
    fetch("/api/v1/customers", { cache: "no-store" })
      .then((resposta) => (resposta.ok ? resposta.json() : null))
      .then((dados) => {
        if (dados?.clientes) setClientes(dados.clientes);
      })
      .catch(() => {});
  }, []);

  return (
    <datalist id="clientes-cadastrados">
      {clientes.map((item) => (
        <option key={item.id} value={item.nome}>
          {[item.telefone, item.email].filter(Boolean).join(" • ")}
        </option>
      ))}
    </datalist>
  );
}
