"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/app/lib/supabaseBrowser";
import { confirmar as confirmarDialogo } from "../../../lib/dialogo";

type Fator = {
  id: string;
  friendly_name?: string;
  status: string;
};

export default function SegurancaPage() {
  const [fatores, setFatores] = useState<Fator[]>([]);
  const [qr, setQr] = useState("");
  const [segredo, setSegredo] = useState("");
  const [factorId, setFactorId] = useState("");
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [email, setEmail] = useState("");

  const carregar = useCallback(async () => {
    const { data: usuario } = await supabaseBrowser.auth.getUser();
    setEmail(usuario.user?.email ?? "");

    const { data } = await supabaseBrowser.auth.mfa.listFactors();
    const todos = (data?.all ?? []) as Fator[];

    for (const fator of todos.filter((item) => item.status === "unverified")) {
      await supabaseBrowser.auth.mfa.unenroll({ factorId: fator.id });
    }

    setFatores((data?.totp ?? []) as Fator[]);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function iniciar() {
    setErro("");
    setAviso("");

    const { data: usuario, error: erroUsuario } = await supabaseBrowser.auth.getUser();

    if (erroUsuario || !usuario.user) {
      setErro(
        `Sem sessão do Supabase neste navegador (${erroUsuario?.message ?? "usuário não encontrado"}). Saia e entre de novo.`,
      );
      return;
    }

    const { data, error } = await supabaseBrowser.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `Autenticador ${new Date().toLocaleDateString("pt-BR")} ${Date.now()}`,
      issuer: "Minha Loja",
    });

    if (error || !data) {
      setErro(`Não foi possível iniciar a configuração: ${error?.message ?? "sem resposta"}`);
      return;
    }

    setFactorId(data.id);
    setQr(data.totp.qr_code);
    setSegredo(data.totp.secret);
  }

  async function confirmar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro("");

    const { data: desafio, error: erroDesafio } = await supabaseBrowser.auth.mfa.challenge({
      factorId,
    });

    if (erroDesafio || !desafio) {
      setErro(`Não foi possível validar o código: ${erroDesafio?.message ?? "sem resposta"}`);
      return;
    }

    const { error } = await supabaseBrowser.auth.mfa.verify({
      factorId,
      challengeId: desafio.id,
      code: codigo.replace(/\D/g, ""),
    });

    if (error) {
      setErro(`Código inválido: ${error.message}. Confira o relógio do celular.`);
      return;
    }

    setQr("");
    setSegredo("");
    setFactorId("");
    setCodigo("");
    setAviso("Verificação em duas etapas ativada.");
    await carregar();
  }

  async function desativar(id: string) {
    if (!(await confirmarDialogo("Desativar a verificação em duas etapas?"))) return;

    const { error } = await supabaseBrowser.auth.mfa.unenroll({ factorId: id });

    if (error) {
      setErro(`Não foi possível desativar: ${error.message}`);
      return;
    }

    setAviso("Verificação desativada.");
    await carregar();
  }

  return (
    <div className="mx-auto max-w-xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Segurança</h1>
        <p className="text-sm text-slate-500">
          Proteja sua conta com um código do aplicativo autenticador.
          {email ? ` Conta: ${email}` : ""}
        </p>
      </div>

      {erro ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p> : null}
      {aviso ? <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{aviso}</p> : null}

      {fatores.length > 0 ? (
        <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="font-semibold text-slate-900">Ativa</h2>
          {fatores.map((fator) => (
            <div key={fator.id} className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Aplicativo autenticador</span>
              <button
                onClick={() => desativar(fator.id)}
                className="rounded-xl bg-red-50 px-3 py-2 font-semibold text-red-600"
              >
                Desativar
              </button>
            </div>
          ))}
        </div>
      ) : qr ? (
        <form onSubmit={confirmar} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="font-semibold text-slate-900">Configurar</h2>
          <p className="text-sm text-slate-500">
            Leia o código no Google Authenticator, Authy ou 1Password. Se preferir, digite a chave
            abaixo no aplicativo.
          </p>

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR code para o autenticador" className="h-48 w-48" />

          <code className="block break-all rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
            {segredo}
          </code>

          <input
            inputMode="numeric"
            maxLength={6}
            placeholder="Código de 6 dígitos"
            value={codigo}
            onChange={(evento) => setCodigo(evento.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-center text-xl tracking-widest"
          />

          <button className="w-full rounded-xl bg-purple-600 px-4 py-3 font-semibold text-white">
            Ativar verificação
          </button>
        </form>
      ) : (
        <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="font-semibold text-slate-900">Verificação em duas etapas</h2>
          <p className="text-sm text-slate-500">
            Ainda não está ativa nesta conta. Ao ativar, será pedido o código a cada novo login.
          </p>
          <button
            onClick={iniciar}
            className="rounded-xl bg-purple-600 px-4 py-2 font-semibold text-white"
          >
            Ativar agora
          </button>
        </div>
      )}
    </div>
  );
}
