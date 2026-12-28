import type {
  AgencyAgentStatus,
  AgencyArea,
  AgencyDecisionType,
  AgencyLeadStage,
  AgencyOfferStatus,
  AgencySaleStatus,
  AgencyTaskStatus,
} from "@/generated/prisma/enums";

/** Rótulos e regras puras da micro agency. SEM banco: client components importam. */

export type Tom = "neutral" | "brand" | "success" | "danger";

export const AREAS: AgencyArea[] = ["MANAGEMENT", "MARKETING", "SALES"];
export const ROTULO_AREA: Record<AgencyArea, string> = {
  MANAGEMENT: "Gestão",
  MARKETING: "Marketing",
  SALES: "Comercial",
};

export const ROTULO_AGENTE: Record<AgencyAgentStatus, string> = {
  SETUP: "Em montagem",
  ACTIVE: "Ligado",
  PAUSED: "Pausado",
  FAILED: "Parou",
};
export const TOM_AGENTE: Record<AgencyAgentStatus, Tom> = {
  SETUP: "neutral",
  ACTIVE: "success",
  PAUSED: "neutral",
  FAILED: "danger",
};

export const STATUS_TAREFA: AgencyTaskStatus[] = [
  "TODO",
  "DOING",
  "WAITING",
  "DONE",
  "FAILED",
  "CANCELED",
];
export const ROTULO_TAREFA: Record<AgencyTaskStatus, string> = {
  TODO: "A fazer",
  DOING: "Fazendo",
  WAITING: "Esperando você",
  DONE: "Pronta",
  FAILED: "Falhou",
  CANCELED: "Cancelada",
};
export const TOM_TAREFA: Record<AgencyTaskStatus, Tom> = {
  TODO: "neutral",
  DOING: "brand",
  WAITING: "brand",
  DONE: "success",
  FAILED: "danger",
  CANCELED: "neutral",
};

export const ROTULO_DECISAO: Record<AgencyDecisionType, string> = {
  CUSTOMER: "Cliente precisa de você",
  STOPPED: "Algo parou",
  APPROVAL: "Aprovar",
};
/** Ordem da fila: cliente esperando vem antes de tudo. */
export const PRIORIDADE_DECISAO: Record<AgencyDecisionType, number> = {
  CUSTOMER: 0,
  STOPPED: 1,
  APPROVAL: 2,
};

export const ETAPAS: AgencyLeadStage[] = [
  "FOUND",
  "CONTACTED",
  "REPLIED",
  "QUALIFIED",
  "OFFERED",
  "WON",
  "LOST",
  "DO_NOT_CONTACT",
];
export const ROTULO_ETAPA: Record<AgencyLeadStage, string> = {
  FOUND: "Encontrado",
  CONTACTED: "Abordado",
  REPLIED: "Respondeu",
  QUALIFIED: "Qualificado",
  OFFERED: "Em oferta",
  WON: "Ganho",
  LOST: "Perdido",
  DO_NOT_CONTACT: "Não contatar",
};

export const ROTULO_OFERTA: Record<AgencyOfferStatus, string> = {
  DRAFT: "Rascunho",
  ACTIVE: "Ativa",
  PAUSED: "Pausada",
};
export const TOM_OFERTA: Record<AgencyOfferStatus, Tom> = {
  DRAFT: "neutral",
  ACTIVE: "success",
  PAUSED: "danger",
};

export const ROTULO_VENDA: Record<AgencySaleStatus, string> = {
  REVIEW: "Esperando seu ok",
  AWAITING_PAYMENT: "Aguardando pagamento",
  PAID: "Paga",
  CANCELED: "Cancelada",
};
export const TOM_VENDA: Record<AgencySaleStatus, Tom> = {
  REVIEW: "brand",
  AWAITING_PAYMENT: "neutral",
  PAID: "success",
  CANCELED: "danger",
};

/** O que a chave de um agente pode fazer. O Espião não mexe em venda. */
export const ESCOPOS = [
  { id: "tasks.create", label: "Criar tarefa para outros agentes" },
  { id: "leads.read", label: "Ler o funil" },
  { id: "leads.write", label: "Criar e atualizar leads" },
  { id: "offers.read", label: "Ler o catálogo ativo" },
  { id: "sales.create", label: "Registrar venda do catálogo" },
  { id: "overview.read", label: "Ler o resumo de todo o time" },
] as const;
export type Escopo = (typeof ESCOPOS)[number]["id"];

export function nomeDoLead(lead: {
  company: string | null;
  person: string | null;
  instagram?: string | null;
  phone?: string | null;
}) {
  return (
    lead.company ||
    lead.person ||
    (lead.instagram ? `@${lead.instagram}` : null) ||
    lead.phone ||
    "Sem nome"
  );
}

/** Custo de modelo é cobrado em dólar; guardamos em milionésimos (inteiro). */
export function formatarCusto(micros: number) {
  const usd = micros / 1_000_000;
  return `US$ ${usd.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: usd > 0 && usd < 0.1 ? 4 : 2,
  })}`;
}

export type Parametro = { label: string; value: string };

/** Json do banco -> lista de parâmetros, ignorando o que vier malformado. */
export function lerParametros(json: unknown): Parametro[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((p) => {
    if (!p || typeof p !== "object") return [];
    const { label, value } = p as Record<string, unknown>;
    return typeof label === "string" && label.trim()
      ? [{ label: label.trim(), value: String(value ?? "") }]
      : [];
  });
}

/** Só http(s): o link vem de um agente e vira href. Bloqueia "javascript:". */
export function linkSeguro(link: string | null | undefined) {
  return link && /^https?:\/\//i.test(link) ? link : null;
}
