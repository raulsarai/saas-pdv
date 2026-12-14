export type TermosAgenda = {
  profissional: string;
  profissionais: string;
  cliente: string;
  clientes: string;
  atendimento: string;
  atendimentos: string;
};

export type SegmentoAgenda = {
  valor: string;
  rotulo: string;
  termos: TermosAgenda;
  categorias: {
    nome: string;
    servicos: { nome: string; duracao: number; modalidade?: "unit" | "home" | "online" }[];
  }[];
};

const termos = (
  profissional: string,
  profissionais: string,
  cliente: string,
  clientes: string,
  atendimento: string,
  atendimentos: string,
): TermosAgenda => ({ profissional, profissionais, cliente, clientes, atendimento, atendimentos });

export const SEGMENTOS: SegmentoAgenda[] = [
  {
    valor: "beleza",
    rotulo: "Beleza e estética",
    termos: termos("Profissional", "Profissionais", "Cliente", "Clientes", "Atendimento", "Atendimentos"),
    categorias: [
      {
        nome: "Cabelo",
        servicos: [
          { nome: "Corte feminino", duracao: 60 },
          { nome: "Corte masculino", duracao: 30 },
          { nome: "Escova", duracao: 45 },
          { nome: "Coloração", duracao: 120 },
          { nome: "Hidratação", duracao: 60 },
        ],
      },
      {
        nome: "Unhas",
        servicos: [
          { nome: "Manicure", duracao: 45 },
          { nome: "Pedicure", duracao: 60 },
          { nome: "Esmaltação em gel", duracao: 60 },
        ],
      },
      {
        nome: "Estética",
        servicos: [
          { nome: "Design de sobrancelha", duracao: 30 },
          { nome: "Limpeza de pele", duracao: 60 },
          { nome: "Depilação", duracao: 30 },
        ],
      },
      { nome: "Barba", servicos: [{ nome: "Barba", duracao: 30 }] },
    ],
  },
  {
    valor: "saude",
    rotulo: "Saúde e clínicas",
    termos: termos("Profissional", "Profissionais", "Paciente", "Pacientes", "Consulta", "Consultas"),
    categorias: [
      {
        nome: "Consultas",
        servicos: [
          { nome: "Primeira consulta", duracao: 60 },
          { nome: "Retorno", duracao: 30 },
          { nome: "Avaliação", duracao: 45 },
          { nome: "Teleconsulta", duracao: 30, modalidade: "online" },
        ],
      },
      {
        nome: "Procedimentos",
        servicos: [
          { nome: "Sessão de terapia", duracao: 50 },
          { nome: "Procedimento", duracao: 45 },
        ],
      },
    ],
  },
  {
    valor: "pet",
    rotulo: "Pet shop e veterinária",
    termos: termos("Profissional", "Profissionais", "Tutor", "Tutores", "Atendimento", "Atendimentos"),
    categorias: [
      {
        nome: "Banho e tosa",
        servicos: [
          { nome: "Banho", duracao: 60 },
          { nome: "Tosa higiênica", duracao: 45 },
          { nome: "Banho e tosa", duracao: 90 },
        ],
      },
      {
        nome: "Veterinário",
        servicos: [
          { nome: "Consulta veterinária", duracao: 30 },
          { nome: "Vacinação", duracao: 20 },
        ],
      },
    ],
  },
  {
    valor: "automotivo",
    rotulo: "Automotivo e estética automotiva",
    termos: termos("Técnico", "Técnicos", "Cliente", "Clientes", "Serviço", "Serviços"),
    categorias: [
      {
        nome: "Lavagem",
        servicos: [
          { nome: "Lavagem simples", duracao: 40 },
          { nome: "Lavagem completa", duracao: 90 },
        ],
      },
      {
        nome: "Estética automotiva",
        servicos: [
          { nome: "Higienização interna", duracao: 120 },
          { nome: "Polimento", duracao: 180 },
          { nome: "Vitrificação", duracao: 240 },
        ],
      },
    ],
  },
  {
    valor: "fitness",
    rotulo: "Fitness e bem-estar",
    termos: termos("Instrutor", "Instrutores", "Aluno", "Alunos", "Aula", "Aulas"),
    categorias: [
      {
        nome: "Treinos",
        servicos: [
          { nome: "Personal training", duracao: 60 },
          { nome: "Avaliação física", duracao: 45 },
        ],
      },
      {
        nome: "Aulas",
        servicos: [
          { nome: "Aula experimental", duracao: 50 },
          { nome: "Aula em grupo", duracao: 60 },
        ],
      },
    ],
  },
  {
    valor: "educacao",
    rotulo: "Educação e consultoria",
    termos: termos("Professor", "Professores", "Aluno", "Alunos", "Aula", "Aulas"),
    categorias: [
      {
        nome: "Aulas",
        servicos: [
          { nome: "Aula individual", duracao: 60 },
          { nome: "Aula em grupo", duracao: 90 },
        ],
      },
      {
        nome: "Consultoria",
        servicos: [
          { nome: "Reunião de diagnóstico", duracao: 45, modalidade: "online" },
          { nome: "Mentoria", duracao: 60, modalidade: "online" },
        ],
      },
    ],
  },
  {
    valor: "tecnico",
    rotulo: "Serviços técnicos e a domicílio",
    termos: termos("Técnico", "Técnicos", "Cliente", "Clientes", "Visita", "Visitas"),
    categorias: [
      {
        nome: "Visitas",
        servicos: [
          { nome: "Orçamento", duracao: 30, modalidade: "home" },
          { nome: "Visita técnica", duracao: 60, modalidade: "home" },
          { nome: "Instalação", duracao: 120, modalidade: "home" },
          { nome: "Manutenção", duracao: 90, modalidade: "home" },
        ],
      },
    ],
  },
  {
    valor: "outro",
    rotulo: "Outro segmento",
    termos: termos("Profissional", "Profissionais", "Cliente", "Clientes", "Atendimento", "Atendimentos"),
    categorias: [{ nome: "Serviços", servicos: [{ nome: "Serviço padrão", duracao: 60 }] }],
  },
];

export const termosDoSegmento = (valor: string) =>
  (SEGMENTOS.find((item) => item.valor === valor) ?? SEGMENTOS[0]).termos;
