import { prisma } from "@/lib/prisma";
import { lerCorpo, rotaDoAgente } from "@/features/agency/api";
import { AgencyError } from "@/features/agency/errors";
import { STATUS_TAREFA } from "@/features/agency/labels";
import { criarTarefa, exigirLigado } from "@/features/agency/tasks";
import type { AgencyTaskStatus } from "@/generated/prisma/enums";

/** Tarefas do próprio agente. ?status=TODO filtra. */
export const GET = rotaDoAgente(null, async (agente, request) => {
  const status = new URL(request.url).searchParams.get("status");
  if (status && !STATUS_TAREFA.includes(status as AgencyTaskStatus)) {
    throw new AgencyError(`Status inválido. Use um de: ${STATUS_TAREFA.join(", ")}`);
  }
  return {
    tasks: await prisma.agencyTask.findMany({
      where: {
        agentId: agente.id,
        ...(status ? { status: status as AgencyTaskStatus } : {}),
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
    }),
  };
});

/** Cria tarefa para si mesmo ou, com a permissão tasks.create, para outro. */
export const POST = rotaDoAgente(null, async (agente, request) => {
  await exigirLigado(agente);
  const corpo = await lerCorpo(request);
  const slug = corpo.texto("agent") ?? agente.slug;

  let agentId = agente.id;
  if (slug !== agente.slug) {
    if (!agente.scopes.includes("tasks.create")) {
      throw new AgencyError(`${agente.name} não tem a permissão tasks.create`, 403);
    }
    const alvo = await prisma.agencyAgent.findUnique({ where: { slug } });
    if (!alvo) throw new AgencyError(`Agente "${slug}" não existe`, 404);
    agentId = alvo.id;
  }

  const parentId = corpo.texto("parentId") ?? null;
  if (parentId && !(await prisma.agencyTask.findUnique({ where: { id: parentId } }))) {
    throw new AgencyError("parentId não existe", 404);
  }

  return criarTarefa({
    agentId,
    title: corpo.obrigatorio("title"),
    kind: corpo.texto("kind") ?? null,
    brief: corpo.texto("brief") ?? "",
    dueAt: corpo.data("dueAt"),
    parentId,
    createdBy: agente.name,
    idempotencyKey: corpo.chaveUnica(agente),
  });
});
