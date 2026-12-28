import { lerCorpo, rotaDoAgente } from "@/features/agency/api";
import { finalizarTarefa } from "@/features/agency/tasks";

/** Termina a tarefa: { result, link, costUsd } ou { error, costUsd }. */
export const PATCH = rotaDoAgente<{ id: string }>(null, async (agente, request, { id }) => {
  const corpo = await lerCorpo(request);
  return finalizarTarefa(agente, id, {
    result: corpo.texto("result") ?? undefined,
    link: corpo.texto("link") ?? null,
    error: corpo.texto("error") ?? null,
    costMicros: corpo.custo(),
  });
});
