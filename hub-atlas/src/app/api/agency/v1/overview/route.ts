import { rotaDoAgente } from "@/features/agency/api";
import { getFila, getResumo, getTime } from "@/features/agency/queries";

/** Tudo que o Gerente precisa para montar o boletim. */
export const GET = rotaDoAgente("overview.read", async () => {
  const [summary, fila, time] = await Promise.all([getResumo(), getFila(), getTime()]);
  return {
    summary,
    queue: fila.map((d) => ({
      id: d.id,
      type: d.type,
      title: d.title,
      agent: d.agent.name,
      createdAt: d.createdAt,
    })),
    team: time.map((a) => ({
      slug: a.slug,
      name: a.name,
      status: a.status,
      openTasks: a.pendentes,
      costMicrosToday: a.gastoHoje,
      lastSeenAt: a.lastSeenAt,
    })),
  };
});
