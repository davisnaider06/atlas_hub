import { lerCorpo, rotaDoAgente } from "@/features/agency/api";
import { atualizarLead, etapaValida } from "@/features/agency/leads";
import { exigirLigado } from "@/features/agency/tasks";

export const PATCH = rotaDoAgente<{ id: string }>(
  "leads.write",
  async (agente, request, { id }) => {
    await exigirLigado(agente);
    const c = await lerCorpo(request);
    const stage = c.texto("stage");
    return atualizarLead(
      id,
      {
        company: c.texto("company"),
        person: c.texto("person"),
        phone: c.texto("phone"),
        instagram: c.texto("instagram"),
        email: c.texto("email"),
        consent: c.booleano("consent"),
        pain: c.texto("pain"),
        summary: c.texto("summary"),
        outreach: c.texto("outreach"),
        lossReason: c.texto("lossReason"),
        note: c.texto("note"),
        ...(stage ? { stage: etapaValida(stage) } : {}),
      },
      { nome: agente.name, agente },
    );
  },
);
