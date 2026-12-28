import { prisma } from "@/lib/prisma";
import { lerCorpo, rotaDoAgente } from "@/features/agency/api";
import { venderPeloAgente } from "@/features/agency/sales";
import { exigirLigado } from "@/features/agency/tasks";

/** Vendas deste agente. Só cobrar quando status = AWAITING_PAYMENT. */
export const GET = rotaDoAgente("sales.create", async (agente) => ({
  sales: await prisma.agencySale.findMany({
    where: { agentId: agente.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  }),
}));

/** { leadId, offer }. Não existe campo de preço: ele vem do catálogo. */
export const POST = rotaDoAgente("sales.create", async (agente, request) => {
  await exigirLigado(agente);
  const c = await lerCorpo(request);
  return venderPeloAgente(agente, {
    leadId: c.obrigatorio("leadId"),
    offerSlug: c.obrigatorio("offer"),
    notes: c.texto("notes") ?? null,
    idempotencyKey: c.chaveUnica(agente),
  });
});
