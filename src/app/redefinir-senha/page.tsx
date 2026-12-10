"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/app/lib/supabaseBrowser";

export default function RedefinirSenhaPage() {
  const router = useRouter();
  const [pronto, setPronto] = useState(false);
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [erro, setErro] = useState("");
  const [mensagem, setMensagem] = useState("");

  useEffect(() => {
    supabaseBrowser.auth.getSession().then(({ data }) => {
      setPronto(Boolean(data.session));
    });
  }, []);

  async function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro("");
    setMensagem("");

    if (senha.length < 6) {
      setErro("A senha precisa ter pelo menos 6 caracteres.");
      return;
    }

    if (senha !== confirmacao) {
      setErro("As senhas não conferem.");
      return;
    }

    const { error } = await supabaseBrowser.auth.updateUser({ password: senha });

    if (error) {
      setErro("Não foi possível alterar a senha. O link pode ter expirado.");
      return;
    }

    setMensagem("Senha alterada. Redirecionando para o login…");
    await supabaseBrowser.auth.signOut();
    setTimeout(() => router.push("/login"), 1500);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <form
        onSubmit={salvar}
        className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-sm"
      >
        <h1 className="text-xl font-bold text-slate-900">Nova senha</h1>

        {!pronto ? (
          <p className="text-sm text-slate-500">Validando o link de recuperação…</p>
        ) : (
          <>
            {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}
            {mensagem ? (
              <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{mensagem}</p>
            ) : null}

            <input
              type="password"
              required
              placeholder="Nova senha"
              value={senha}
              onChange={(evento) => setSenha(evento.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="password"
              required
              placeholder="Repita a nova senha"
              value={confirmacao}
              onChange={(evento) => setConfirmacao(evento.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2"
            />

            <button className="w-full rounded-xl bg-purple-600 px-4 py-3 font-semibold text-white">
              Salvar nova senha
            </button>
          </>
        )}
      </form>
    </main>
  );
}
