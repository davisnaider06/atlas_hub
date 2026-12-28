import { especificacaoDe, gastoDeHoje } from "@/features/agency/agents";
import { rotaDoAgente } from "@/features/agency/api";
import { getSettings } from "@/features/agency/settings";

/** O agente lê a própria especificação antes de cada rotina. */
export const GET = rotaDoAgente(null, async (agente) => {
  const [ajustes, gasto] = await Promise.all([getSettings(), gastoDeHoje(agente.id)]);
  return {
    slug: agente.slug,
    name: agente.name,
    role: agente.role,
    status: agente.status,
    canWork: agente.status === "ACTIVE" && !ajustes.allPaused,
    version: agente.version,
    ...especificacaoDe(agente),
    costMicrosToday: gasto,
  };
});
