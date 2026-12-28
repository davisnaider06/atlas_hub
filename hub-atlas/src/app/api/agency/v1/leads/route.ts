import { prisma } from "@/lib/prisma";
import { lerCorpo, rotaDoAgente } from "@/features/agency/api";
import { criarLead, etapaValida } from "@/features/agency/leads";
import { exigirLigado } from "@/features/agency/tasks";
import { normalizarTelefone } from "@/features/whatsapp/link";

/** ?phone= acha quem escreveu no WhatsApp; ?stage= lista uma etapa. */
export const GET = rotaDoAgente("leads.read", async (_agente, request) => {
  const busca = new URL(request.url).searchParams;
  const phone = busca.get("phone");
  const stage = busca.get("stage");
  return {
    leads: await prisma.agencyLead.findMany({
      where: {
        // telefone que não normaliza não pode virar "sem filtro"
        ...(phone ? { phone: normalizarTelefone(phone) ?? "invalido" } : {}),
        ...(stage ? { stage: etapaValida(stage) } : {}),
      },
      orderBy: { updatedAt: "desc" },
      take: 100,
    }),
  };
});

/** { created: false } = já existia; os dados dele voltam sem alteração. */
export const POST = rotaDoAgente("leads.write", async (agente, request) => {
  await exigirLigado(agente);
  const c = await lerCorpo(request);
  const { lead, criado } = await criarLead(
    {
      company: c.texto("company"),
      person: c.texto("person"),
      phone: c.texto("phone"),
      instagram: c.texto("instagram"),
      email: c.texto("email"),
      source: c.texto("source"),
      consent: c.booleano("consent"),
      pain: c.texto("pain"),
      summary: c.texto("summary"),
      outreach: c.texto("outreach"),
    },
    { nome: agente.name, agentId: agente.id },
  );
  return { created: criado, lead };
});
