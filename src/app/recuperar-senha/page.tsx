"use client";

import Link from "next/link";
import { useState } from "react";
import { supabaseBrowser } from "@/app/lib/supabaseBrowser";

export default function RecuperarSenhaPage() {
  const [email, setEmail] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro("");
    setMensagem("");
    setEnviando(true);

    const { error } = await supabaseBrowser.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/redefinir-senha`,
    });

    setEnviando(false);

    if (error) {
      setErro("Não foi possível enviar o e-mail. Confira o endereço e tente de novo.");
      return;
    }

    setMensagem("Se este e-mail tiver conta, o link de recuperação chegará em instantes.");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <form
        onSubmit={enviar}
        className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-sm"
      >
        <h1 className="text-xl font-bold text-slate-900">Recuperar senha</h1>
        <p className="text-sm text-slate-500">
          Enviaremos um link para você criar uma nova senha.
        </p>

        {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}
        {mensagem ? (
          <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{mensagem}</p>
        ) : null}

        <input
          type="email"
          required
          placeholder="seu@email.com"
          value={email}
          onChange={(evento) => setEmail(evento.target.value)}
          className="w-full rounded-xl border border-slate-200 px-3 py-2"
        />

        <button
          disabled={enviando}
          className="w-full rounded-xl bg-purple-600 px-4 py-3 font-semibold text-white disabled:opacity-60"
        >
          {enviando ? "Enviando…" : "Enviar link"}
        </button>

        <Link href="/login" className="block text-center text-sm text-slate-500 hover:underline">
          Voltar para o login
        </Link>
      </form>
    </main>
  );
}
