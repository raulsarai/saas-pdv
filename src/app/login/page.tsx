import RedirecionarLogin from "./RedirecionarLogin";

// O formulário é desenhado pelo GuardaLogin (layout raiz); esta página só redireciona quem já está logado.
export const instant = false;

export default function PaginaLogin() {
  return <RedirecionarLogin />;
}
