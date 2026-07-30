"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireCapability } from "@/features/auth/current-user";
import { can } from "@/features/auth/permissions";
import { encerra, proximoVencimento, MAX_TOQUES } from "./cadence";
import type { FollowUpOutcome } from "@/generated/prisma/enums";

const OUTCOMES: FollowUpOutcome[] = [
  "NO_ANSWER",
  "AWAITING",
  "WILL_RESPOND",
  "ENGAGED",
  "NOT_INTERESTED",
];

function revalidar(contactId: string) {
  revalidatePath(`/dashboard/leads/${contactId}`);
  revalidatePath("/dashboard/routine");
  revalidatePath("/dashboard");
}

/** Inicia a sequência: cria o toque 1 para hoje. O dono é o SDR do contato. */
export async function startFollowUp(contactId: string) {
  const user = await requireCapability("crm.manage");

  const contato = await prisma.contact.findUnique({ where: { id: contactId } });
  if (!contato) throw new Error("Contato não encontrado");

  const jaAtivo = await prisma.followUp.findFirst({
    where: { contactId, status: "PENDING" },
  });
  if (jaAtivo) throw new Error("Já existe um follow-up em andamento");

  await prisma.followUp.create({
    data: {
      contactId,
      assignedToId: contato.ownerId ?? user.id,
      step: 1,
      dueAt: new Date(),
    },
  });

  revalidar(contactId);
}

/**
 * Registra o desfecho de um toque. Agenda o próximo automaticamente, a menos que
 * o desfecho encerre a sequência ou a régua tenha chegado ao 12º toque.
 */
export async function logFollowUp(
  followUpId: string,
  outcomeRaw: string,
  notes?: string,
) {
  const user = await requireCapability("crm.manage");
  if (!OUTCOMES.includes(outcomeRaw as FollowUpOutcome)) {
    throw new Error("Desfecho inválido");
  }
  const outcome = outcomeRaw as FollowUpOutcome;

  const toque = await prisma.followUp.findUnique({ where: { id: followUpId } });
  if (!toque || toque.status !== "PENDING") throw new Error("Toque não encontrado");

  // um SDR só registra o próprio; quem coordena (tasks.assign) pode registrar de outros
  if (toque.assignedToId !== user.id && !can(user.role, "tasks.assign")) {
    throw new Error("Este follow-up é de outra pessoa");
  }

  await prisma.followUp.update({
    where: { id: followUpId },
    data: {
      status: "DONE",
      outcome,
      doneAt: new Date(),
      notes: notes?.trim() || toque.notes,
    },
  });

  // agenda o próximo, se não encerrou e ainda há régua
  const proximo = encerra(outcome) ? null : proximoVencimento(toque.step);
  if (proximo && toque.step < MAX_TOQUES) {
    await prisma.followUp.create({
      data: {
        contactId: toque.contactId,
        assignedToId: toque.assignedToId,
        step: toque.step + 1,
        dueAt: proximo,
      },
    });
  }

  revalidar(toque.contactId);
}

/** Encerra a sequência sem registrar desfecho (cancela o toque pendente). */
export async function stopFollowUp(contactId: string) {
  await requireCapability("crm.manage");
  await prisma.followUp.deleteMany({ where: { contactId, status: "PENDING" } });
  revalidar(contactId);
}
