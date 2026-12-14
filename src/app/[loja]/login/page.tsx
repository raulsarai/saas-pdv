import RedirecionarLogin from "./RedirecionarLogin";

// O GuardaLogin (layout raiz) lê o endereço em tempo de execução; esta rota não tem versão pré-renderizada.
export const instant = false;

export default function PaginaLoginDaLoja() {
  return <RedirecionarLogin />;
}
