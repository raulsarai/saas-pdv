import { z } from 'zod';
import type { AuthContext } from '@/server/http/with-auth';
import { ApiError } from '@/server/http/api-error';
import { converterImagens } from '@/server/modules/images';

const texto = (max: number) => z.string().trim().max(max).default('');
const percentual = z.number().min(0).max(999);

const empresaSchema = z.object({
  nome: z.string().trim().min(1, 'Informe o nome da empresa.').max(120),
  razaoSocial: texto(160),
  documento: texto(20),
  slogan: texto(200),
  telefone: texto(30),
  email: texto(160),
  site: texto(200),
  instagram: texto(100),
  logo: z.string().max(3_000_000).default(''),
  cep: texto(12),
  rua: texto(160),
  numero: texto(20),
  bairro: texto(100),
  cidade: texto(100),
  uf: texto(2),
});

const comercialSchema = z.object({
  taxaCartao: percentual,
  impostos: percentual,
  custoFixoRateado: percentual,
  margemVarejo: percentual,
  margemAtacado: percentual,
  estoqueBaixo: z.number().int().min(0).max(100_000),
  descontoMaximo: z.number().min(0).max(100),
  descontoFuncionario: z
    .object({
      funcionario: z.number().min(0).max(100),
      gerente: z.number().min(0).max(100),
      owner: z.number().min(0).max(100),
    })
    .default({ funcionario: 30, gerente: 50, owner: 100 }),
  gerenteAutorizaCortesia: z.boolean().default(true),
  gerenteConfiguraDescontoFuncionario: z.boolean().default(false),
  gerentePodeBaixarPerdas: z.boolean().default(true),
  gerentePodeCancelarVenda: z.boolean().default(true),
  funcionarioPodeCancelarVenda: z.boolean().default(false),
  funcionarioPodeFecharCaixa: z.boolean().default(true),
  metaMensal: z.number().min(0).max(1_000_000_000),
  vendaVarejo: z.boolean(),
  vendaAtacado: z.boolean(),
  formaPagamentoPadrao: z.enum(['Dinheiro', 'Pix', 'Cartão de débito', 'Cartão de crédito']),
  formasAtivas: z.record(z.string(), z.boolean()).default({}),
  exigirCliente: z.boolean().default(false),
});

const cupomSchema = z.object({
  titulo: texto(80),
  rodape: texto(300),
  mostrarLogo: z.boolean(),
  mostrarEmpresa: z.boolean(),
  mostrarAvisoFiscal: z.boolean(),
});

const aparenciaSchema = z.object({
  cores: z.record(z.string(), z.string().max(30)).default({}),
  corTextoCampos: texto(30),
  corFundo: texto(30),
  cabecalhoGradiente: z.boolean(),
  cantos: z.enum(['reto', 'padrao', 'arredondado']),
});

export const settingsSchema = z
  .object({
    config: z.object({
      empresa: empresaSchema,
      comercial: comercialSchema,
      cupom: cupomSchema,
      aparencia: aparenciaSchema,
    }),
    login: z.record(z.string(), z.unknown()).default({}),
  })
  .superRefine((dados, contexto) => {
    if (!dados.config.comercial.vendaVarejo && !dados.config.comercial.vendaAtacado) {
      contexto.addIssue({
        code: 'custom',
        message: 'Mantenha pelo menos um tipo de venda ativo (varejo ou atacado).',
      });
    }

    if (JSON.stringify(dados.login).length > 6_000_000) {
      contexto.addIssue({ code: 'custom', message: 'Configuração da tela de login grande demais.' });
    }
  });

export type SettingsInput = z.infer<typeof settingsSchema>;

type SettingsRow = {
  app_config: Record<string, unknown> | null;
  login_config: Record<string, unknown> | null;
};

export async function getSettings(ctx: AuthContext) {
  const { data, error } = await ctx.supabase
    .from('store_settings')
    .select('app_config, login_config')
    .eq('tenant_id', ctx.tenantId)
    .maybeSingle();

  if (error) {
    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'getSettings', message: error.message })
    );
    throw new ApiError(500, 'SETTINGS_READ_FAILED', 'Não foi possível ler as configurações.');
  }

  const linha = data as SettingsRow | null;
  const config = (linha?.app_config ?? {}) as Record<string, unknown>;
  const vazio = Object.keys(config).length === 0;

  if (!vazio && ctx.role === 'cashier') {
    const comercial = (config.comercial ?? {}) as Record<string, unknown>;

    config.comercial = {
      ...comercial,
      taxaCartao: 0,
      impostos: 0,
      custoFixoRateado: 0,
      margemVarejo: 0,
      margemAtacado: 0,
      metaMensal: 0,
    };
  }

  return { vazio, config, login: linha?.login_config ?? {} };
}

export async function saveSettings(ctx: AuthContext, input: SettingsInput) {
  if (ctx.role === 'manager') {
    await salvarFaixasDoGerente(ctx, input);
    return;
  }

  const config = await converterImagens(ctx, input.config, 'loja');
  const login = await converterImagens(ctx, input.login, 'login');

  const { error } = await ctx.supabase.rpc('save_settings', {
    p_tenant_id: ctx.tenantId,
    p_config: config,
    p_login: login,
  });

  if (error) {
    if (error.message.includes('Permissão negada')) {
      throw new ApiError(403, 'FORBIDDEN', 'Somente o proprietário altera as configurações.');
    }

    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'saveSettings', message: error.message })
    );
    throw new ApiError(400, 'SETTINGS_SAVE_FAILED', error.message);
  }
}

async function salvarFaixasDoGerente(ctx: AuthContext, input: SettingsInput) {
  const faixas = (input.config.comercial as { descontoFuncionario?: unknown }).descontoFuncionario;

  const { error } = await ctx.supabase.rpc('save_employee_discount_tiers', {
    p_tenant_id: ctx.tenantId,
    p_tiers: faixas,
  });

  if (error) {
    if (error.message.includes('Permissão negada')) {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'O proprietário não liberou a edição do desconto de funcionário para gerentes.',
      );
    }

    console.error(
      JSON.stringify({ level: 'ERROR', requestId: ctx.requestId, where: 'salvarFaixasDoGerente', message: error.message })
    );
    throw new ApiError(400, 'SETTINGS_SAVE_FAILED', error.message);
  }
}
