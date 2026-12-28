import type { Role } from "@/generated/prisma/enums";

/**
 * Capacidades do sistema. Telas e server actions perguntam por CAPACIDADE
 * ("pode gerenciar equipe?"), nunca por papel ("é OWNER?") — assim criar um
 * papel novo não exige caçar comparações espalhadas pelo código.
 */
export type Capability =
  | "team.manage" // convidar/remover pessoas e mudar papéis
  | "tasks.assign" // criar tarefa NO NOME DE outra pessoa e ver a rotina dela
  | "services.manage" // catálogo de serviços
  | "finance.view" // ver receita, contratos e parcelas
  | "finance.manage" // criar/editar contratos, baixar parcelas
  | "finance.expenses" // despesas — SÓ sócios
  | "metrics.view" // desempenho e metas dos SDRs
  | "crm.manage" // criar/editar/excluir leads e clientes
  | "crm.view"
  | "appointments.manage"
  | "agency.manage" // time de agentes de IA da micro agency: SÓ sócios
  | "dashboard.view";

const MATRIZ: Record<Role, Capability[]> = {
  OWNER: [
    "team.manage",
    "tasks.assign",
    "services.manage",
    "finance.view",
    "finance.manage",
    "finance.expenses",
    "metrics.view",
    "agency.manage",
    "crm.manage",
    "crm.view",
    "appointments.manage",
    "dashboard.view",
  ],
  ADMIN: [
    "tasks.assign",
    "services.manage",
    // administrador vê e mexe no faturamento, mas NÃO nas despesas (só sócio)
    "finance.view",
    "finance.manage",
    "metrics.view",
    "crm.manage",
    "crm.view",
    "appointments.manage",
    "dashboard.view",
  ],
  MEMBER: ["crm.manage", "crm.view", "appointments.manage", "dashboard.view"],
  CLIENT: [],
};

export function can(role: Role | undefined | null, cap: Capability) {
  if (!role) return false;
  return MATRIZ[role]?.includes(cap) ?? false;
}

/**
 * Todas as capacidades de um papel — direto da matriz.
 *
 * Use isto (e não uma lista à parte) pra dizer ao menu o que mostrar: uma lista
 * hardcoded desatualiza silenciosamente quando se adiciona uma capacidade nova,
 * e o item some do menu sem erro nenhum. Já aconteceu com o Financeiro.
 */
export function capacidadesDe(role: Role | undefined | null): Capability[] {
  if (!role) return [];
  return MATRIZ[role] ?? [];
}

/** Quem tem acesso à área administrativa (qualquer coisa fora do portal). */
export function podeAcessarPainel(role: Role | undefined | null) {
  return can(role, "dashboard.view");
}

/** Pra onde a pessoa vai ao logar / ao abrir a raiz. Equipe cai no painel;
 *  cliente cai no portal. Fonte única pra não espalhar essa decisão. */
export function rotaInicial(role: Role | undefined | null) {
  return podeAcessarPainel(role) ? "/dashboard" : "/portal";
}

export const ROTULO_PAPEL: Record<Role, string> = {
  OWNER: "Sócio",
  ADMIN: "Administrador",
  MEMBER: "Colaborador",
  CLIENT: "Cliente",
};

export const DESCRICAO_PAPEL: Record<Role, string> = {
  OWNER: "Acesso total, incluindo gerenciar a equipe.",
  ADMIN: "Opera o CRM, agendamentos e o catálogo de serviços.",
  MEMBER: "Trabalha leads e agendamentos. Não acessa serviços nem equipe.",
  CLIENT: "Acesso apenas ao portal do cliente.",
};

/** Papéis que podem ser atribuídos na tela de Equipe. */
export const PAPEIS_ATRIBUIVEIS: Role[] = ["OWNER", "ADMIN", "MEMBER", "CLIENT"];
