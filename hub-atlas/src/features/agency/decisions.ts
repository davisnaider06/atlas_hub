import { prisma } from "@/lib/prisma";
import type { AgencyDecisionType } from "@/generated/prisma/enums";
import { AgencyError } from "./errors";
import { notificarDecisao } from "./notify";

export type NovaDecisao = {
  type: AgencyDecisionType;
  title: string;
  detail?: string;
  link?: string | null;
  options?: string[];
  agentId: string;
  taskId?: string | null;
  leadId?: string | null;
  saleId?: string | null;
  idempotencyKey?: string | null;
};

/**
 * Coloca algo na fila do dono. Cliente esperando e agente parado avisam no
 * WhatsApp na hora; aprovação só fica na fila, pra não virar interrupção.
 *
 * Cliente que já está na fila não gera segundo aviso: a mensagem nova é
 * devolvida como a decisão que já existe.
 */
export async function abrirDecisao(d: NovaDecisao) {
  if (d.idempotencyKey) {
    const existente = await prisma.agencyDecision.findUnique({
      where: { idempotencyKey: d.idempotencyKey },
    });
    if (existente) return existente;
  }
  if (d.type === "CUSTOMER") {
    if (!d.leadId) throw new AgencyError("Aviso de cliente precisa do lead");
    const aberta = await prisma.agencyDecision.findFirst({
      where: { type: "CUSTOMER", status: "OPEN", leadId: d.leadId },
    });
    if (aberta) return aberta;
  }

  const decisao = await prisma.agencyDecision.create({
    data: { ...d, detail: d.detail ?? "", options: d.options ?? [] },
  });
  if (d.type !== "APPROVAL") await notificarDecisao(decisao.id);
  return decisao;
}
