import { rotaDoAgente } from "@/features/agency/api";
import { pegarProxima } from "@/features/agency/tasks";

/** Pega a próxima tarefa e abre a execução. { task: null } = nada a fazer. */
export const POST = rotaDoAgente(null, async (agente) => ({
  task: await pegarProxima(agente),
}));
