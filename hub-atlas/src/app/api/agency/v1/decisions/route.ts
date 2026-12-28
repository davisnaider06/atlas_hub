import { prisma } from "@/lib/prisma";
import { lerCorpo, rotaDoAgente } from "@/features/agency/api";
import { abrirDecisao } from "@/features/agency/decisions";
import { AgencyError } from "@/features/agency/errors";

/** Decisões que este agente pediu, com a resposta quando houver. */
export const GET = rotaDoAgente(null, async (agente) => ({
  decisions: await prisma.agencyDecision.findMany({
    where: { agentId: agente.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  }),
}));

/**
 * Chama uma pessoa. type:
 * - CUSTOMER: cliente precisa de gente (exige leadId); avisa no WhatsApp
 * - STOPPED: algo parou; avisa no WhatsApp
 * - APPROVAL: pergunta com `options`; fica na fila
 */
export const POST = rotaDoAgente(null, async (agente, request) => {
  const corpo = await lerCorpo(request);
  const type = corpo.obrigatorio("type");
  if (type !== "CUSTOMER" && type !== "STOPPED" && type !== "APPROVAL") {
    throw new AgencyError('"type" deve ser CUSTOMER, STOPPED ou APPROVAL');
  }

  const leadId = corpo.texto("leadId") ?? null;
  if (leadId) {
    if (!agente.scopes.includes("leads.read")) {
      throw new AgencyError(`${agente.name} não tem a permissão leads.read`, 403);
    }
    if (!(await prisma.agencyLead.findUnique({ where: { id: leadId } }))) {
      throw new AgencyError("Lead não encontrado", 404);
    }
  }

  const options = type === "APPROVAL" ? corpo.lista("options") : [];
  if (options.length > 6) throw new AgencyError("Use no máximo 6 opções");

  return abrirDecisao({
    type,
    title: corpo.obrigatorio("title"),
    detail: corpo.texto("detail") ?? "",
    link: corpo.texto("link") ?? null,
    options,
    agentId: agente.id,
    leadId,
    idempotencyKey: corpo.chaveUnica(agente),
  });
});
