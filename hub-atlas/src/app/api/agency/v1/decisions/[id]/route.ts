import { prisma } from "@/lib/prisma";
import { rotaDoAgente } from "@/features/agency/api";
import { AgencyError } from "@/features/agency/errors";

export const GET = rotaDoAgente<{ id: string }>(null, async (agente, _request, { id }) => {
  const decisao = await prisma.agencyDecision.findFirst({
    where: { id, agentId: agente.id },
  });
  if (!decisao) throw new AgencyError("Decisão não encontrada", 404);
  return decisao;
});
