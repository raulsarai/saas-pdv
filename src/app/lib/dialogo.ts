export type OpcoesDialogo = {
  titulo?: string;
  mensagem: string;
  confirmarTexto?: string;
  cancelarTexto?: string;
  perigo?: boolean;
};

export type PedidoDialogo = OpcoesDialogo & {
  id: number;
  tipo: "confirmar" | "avisar";
  resolver: (valor: boolean) => void;
};

type Ouvinte = (pedido: PedidoDialogo) => void;

let ouvinte: Ouvinte | null = null;
let contador = 0;
const pendentes: PedidoDialogo[] = [];

export function registrarHost(novo: Ouvinte) {
  ouvinte = novo;
  pendentes.splice(0).forEach((pedido) => novo(pedido));

  return () => {
    if (ouvinte === novo) ouvinte = null;
  };
}

function abrir(tipo: "confirmar" | "avisar", opcoes: string | OpcoesDialogo) {
  const base: OpcoesDialogo =
    typeof opcoes === "string" ? { mensagem: opcoes } : opcoes;

  return new Promise<boolean>((resolver) => {
    contador += 1;

    const pedido: PedidoDialogo = { ...base, id: contador, tipo, resolver };

    if (ouvinte) ouvinte(pedido);
    else pendentes.push(pedido);
  });
}

export function confirmar(opcoes: string | OpcoesDialogo) {
  return abrir("confirmar", opcoes);
}

export function avisar(opcoes: string | OpcoesDialogo) {
  return abrir("avisar", opcoes).then(() => undefined);
}
