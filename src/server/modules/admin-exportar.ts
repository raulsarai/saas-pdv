import { adminClient } from '@/server/supabase-admin';
import { criarZip, paraCsv } from '@/server/zip';

// Tabelas exportadas por loja. Todas têm coluna tenant_id e id.
const TABELAS: { tabela: string; arquivo: string }[] = [
  { tabela: 'products', arquivo: 'produtos' },
  { tabela: 'categories', arquivo: 'categorias' },
  { tabela: 'subcategories', arquivo: 'subcategorias' },
  { tabela: 'suppliers', arquivo: 'fornecedores' },
  { tabela: 'materials', arquivo: 'insumos' },
  { tabela: 'customers', arquivo: 'clientes' },
  { tabela: 'sales', arquivo: 'vendas' },
  { tabela: 'sale_items', arquivo: 'vendas_itens' },
  { tabela: 'sale_payments', arquivo: 'vendas_pagamentos' },
  { tabela: 'cash_sessions', arquivo: 'caixa_sessoes' },
  { tabela: 'purchases', arquivo: 'compras' },
  { tabela: 'purchase_items', arquivo: 'compras_itens' },
  { tabela: 'stock_losses', arquivo: 'perdas' },
  { tabela: 'cashback_movimentos', arquivo: 'cashback' },
  { tabela: 'services', arquivo: 'servicos' },
  { tabela: 'professionals', arquivo: 'profissionais' },
  { tabela: 'appointments', arquivo: 'agendamentos' },
];

const PAGINA = 1000;
const LIMITE_LINHAS = 100_000;

export async function exportarLoja(tenantId: string) {
  const admin = adminClient();

  if (!admin) throw new Error('Chave de serviço ausente.');

  const { data: loja } = await admin.from('tenants').select('*').eq('id', tenantId).maybeSingle();

  if (!loja) return null;

  const arquivos: { nome: string; conteudo: string }[] = [];
  const contagem: Record<string, number> = {};
  const truncadas: string[] = [];

  arquivos.push({ nome: 'loja.csv', conteudo: paraCsv([loja as Record<string, unknown>]) });

  for (const item of TABELAS) {
    const linhas: Record<string, unknown>[] = [];

    for (let inicio = 0; inicio < LIMITE_LINHAS; inicio += PAGINA) {
      const { data, error } = await admin
        .from(item.tabela)
        .select('*')
        .eq('tenant_id', tenantId)
        .order('id', { ascending: true })
        .range(inicio, inicio + PAGINA - 1);

      if (error) throw new Error(`Falha ao ler ${item.tabela}: ${error.message}`);

      const lote = (data ?? []) as Record<string, unknown>[];

      linhas.push(...lote);

      if (lote.length < PAGINA) break;
      if (inicio + PAGINA >= LIMITE_LINHAS) truncadas.push(item.arquivo);
    }

    contagem[item.arquivo] = linhas.length;
    arquivos.push({ nome: item.arquivo + '.csv', conteudo: paraCsv(linhas) });
  }

  const slug = String((loja as { slug?: string }).slug ?? 'loja');
  const geradoEm = new Date().toISOString();

  const leiame = [
    'Exportação de dados do LumosPDV',
    'Loja: ' + String((loja as { name?: string }).name ?? slug),
    'Gerado em: ' + geradoEm,
    '',
    'Cada arquivo .csv usa ponto e vírgula como separador e codificação UTF-8.',
    'Abra no Excel em Dados > De Texto/CSV, ou direto no Google Planilhas.',
    '',
    'Linhas por arquivo:',
    ...Object.entries(contagem).map(([nome, total]) => '- ' + nome + '.csv: ' + total),
    ...(truncadas.length > 0
      ? ['', 'Atenção: estes arquivos passaram de ' + LIMITE_LINHAS + ' linhas e foram cortados: ' + truncadas.join(', ')]
      : []),
    '',
    'Imagens de produtos e logotipos não vão no arquivo; os endereços aparecem nas colunas de imagem.',
  ].join('\r\n');

  arquivos.push({ nome: 'LEIA-ME.txt', conteudo: leiame });

  return { zip: criarZip(arquivos), slug, contagem, geradoEm };
}
