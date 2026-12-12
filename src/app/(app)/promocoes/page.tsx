"use client";

import Promocoes from "../../components/Promocoes";

export default function PaginaPromocoes() {
  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Promoções</h1>
        <p className="text-sm text-slate-500">
          Percentual ou preço fixo, com vigência, piso de margem e limites por venda.
        </p>
      </div>

      <Promocoes />
    </section>
  );
}
