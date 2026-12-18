import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/server/admin';

type PlanoLinha = {
  id: string;
  nome: string;
  preco_mensal: number;
  preco_anual_mensal: number;
  limite_operadores: number | null;
  ordem: number;
};

type RecursoLinha = { nome: string; area: string; plano_minimo: string };

export async function GET(req: Request) {
  // Lê o cabeçalho para a rota ser sempre dinâmica (preços vêm do banco).
  void req.headers.get('accept');

  const admin = supabaseAdmin();

  const [planosRes, recursosRes] = await Promise.all([
    admin
      .from('plans')
      .select('id, nome, preco_mensal, preco_anual_mensal, limite_operadores, ordem')
      .eq('ativo', true)
      .order('ordem', { ascending: true }),
    admin.from('plano_recursos').select('nome, area, plano_minimo').order('area', { ascending: true }),
  ]);

  if (planosRes.error || !planosRes.data) {
    return NextResponse.json({ message: 'Não foi possível carregar os planos.' }, { status: 500 });
  }

  const recursos = (recursosRes.data ?? []) as RecursoLinha[];

  const planos = (planosRes.data as PlanoLinha[]).map((p) => ({
    id: p.id,
    nome: p.nome,
    precoMensal: Number(p.preco_mensal),
    precoAnualMensal: Number(p.preco_anual_mensal),
    precoAnualTotal: Number(p.preco_anual_mensal) * 12,
    limiteOperadores: p.limite_operadores,
    destaques: recursos
      .filter((r) => r.plano_minimo === p.id)
      .slice(0, 7)
      .map((r) => r.nome),
  }));

  return NextResponse.json({ planos }, { headers: { 'Cache-Control': 'no-store' } });
}
