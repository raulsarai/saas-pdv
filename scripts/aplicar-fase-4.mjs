import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";

function ler(arquivo) {
  if (!existsSync(arquivo)) {
    console.error("Arquivo não encontrado: " + arquivo);
    process.exit(1);
  }

  return readFileSync(arquivo, "utf8");
}

function gravar(arquivo, texto) {
  copyFileSync(arquivo, arquivo + ".bak-fase4");
  writeFileSync(arquivo, texto);
  console.log("Atualizado: " + arquivo);
}

function trocar(texto, achar, trocarPor, rotulo) {
  if (texto.includes(trocarPor.trim().slice(0, 60)) && texto.includes(trocarPor)) {
    console.log("Já aplicado: " + rotulo);
    return texto;
  }

  if (!texto.includes(achar)) {
    console.error("Âncora não encontrada: " + rotulo + ". Nada foi alterado.");
    process.exit(1);
  }

  return texto.replace(achar, trocarPor);
}

const servidor = "src/server/modules/public-catalog.ts";
let s = ler(servidor);

if (!s.includes("planoDoCatalogo")) {
  s = trocar(
    s,
    "import { converterImagens } from '@/server/modules/images';",
    `import { converterImagens } from '@/server/modules/images';

type Plano = 'essencial' | 'pro' | 'scale';
const ORDEM: Plano[] = ['essencial', 'pro', 'scale'];

async function planoDoCatalogo(admin: ReturnType<typeof adminClient>, tenantId: string): Promise<Plano> {
  if (!admin) return 'essencial';

  const { data } = await admin
    .from('subscriptions')
    .select('plan_id, status, trial_ends_at, current_period_end')
    .eq('tenant_id', tenantId)
    .maybeSingle();

  const assinatura = data as
    | { plan_id: string | null; status: string | null; trial_ends_at: string | null; current_period_end: string | null }
    | null;

  if (!assinatura) return 'essencial';

  const agora = Date.now();
  const plano = (assinatura.plan_id ?? 'essencial') as Plano;
  const valido = ORDEM.includes(plano) ? plano : 'essencial';
  const emDia =
    assinatura.status === 'active' ||
    assinatura.status === 'exempt' ||
    assinatura.status === 'past_due' ||
    (assinatura.status === 'canceled' &&
      Boolean(assinatura.current_period_end) &&
      new Date(assinatura.current_period_end as string).getTime() > agora);

  if (emDia) return valido;

  if (assinatura.status === 'trialing') {
    const fim = assinatura.trial_ends_at ? new Date(assinatura.trial_ends_at).getTime() : 0;

    if (fim > agora) return 'pro';
  }

  return 'essencial';
}`,
    "helper de plano",
  );
  gravar(servidor, s);
} else {
  console.log("Já aplicado: helper de plano");
}

let s2 = ler(servidor);

s2 = trocar(
  s2,
  "  const config = deLinha(linha);\n  const tenantId = linha.tenant_id;",
  "  const config = deLinha(linha);\n  const tenantId = linha.tenant_id;\n  const plano = await planoDoCatalogo(admin, tenantId);\n  const podeWhatsapp = plano !== 'essencial';\n  const podePedidos = plano !== 'essencial';",
  "plano no catálogo",
);

s2 = trocar(
  s2,
  "      whatsapp: config.whatsappEnabled ? apenasDigitos(config.whatsapp) : '',",
  "      whatsapp: podeWhatsapp && config.whatsappEnabled ? apenasDigitos(config.whatsapp) : '',",
  "whatsapp por plano",
);

s2 = trocar(
  s2,
  "      pedidosAtivos: config.ordersEnabled && !config.paused,",
  "      pedidosAtivos: podePedidos && config.ordersEnabled && !config.paused,",
  "pedidos por plano",
);

gravar(servidor, s2);

const pagina = "src/app/(app)/pedidos-catalogo/page.tsx";
let p = ler(pagina);

if (!p.includes("GuardaPlano")) {
  p = trocar(
    p,
    'import { brl, classeInput } from "../../lib/dominio";',
    'import { brl, classeInput } from "../../lib/dominio";\nimport GuardaPlano from "../../components/GuardaPlano";',
    "import do guarda",
  );

  p = trocar(
    p,
    "  return (\n    <section className=\"space-y-5 text-slate-900\">",
    "  return (\n    <GuardaPlano recurso=\"catalogo.pedidos\">\n    <section className=\"space-y-5 text-slate-900\">",
    "abertura do guarda",
  );

  p = trocar(
    p,
    "    </section>\n  );\n}",
    "    </section>\n    </GuardaPlano>\n  );\n}",
    "fechamento do guarda",
  );

  gravar(pagina, p);
} else {
  console.log("Já aplicado: " + pagina);
}
