"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { buttonClasses } from "@/components/ui/button";
import { fieldClasses, Badge } from "@/components/ui/field";
import { logFollowUp, startFollowUp, stopFollowUp } from "./actions";
import {
  MAX_TOQUES,
  OUTCOMES_EM_ORDEM,
  ROTULO_OUTCOME,
  encerra,
} from "./cadence";
import type { FollowUpOutcome } from "@/generated/prisma/enums";

const dataCurta = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" });

type Toque = {
  id: string;
  step: number;
  status: string;
  dueAt: Date;
  outcome: string | null;
  doneAt: Date | null;
};

export function FollowUpCard({
  contactId,
  toques,
  pendente,
}: {
  contactId: string;
  toques: Toque[];
  pendente: Toque | null;
}) {
  const router = useRouter();
  const [pendendo, startTransition] = useTransition();
  const [notas, setNotas] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  const concluidos = toques.filter((t) => t.status === "DONE");
  const encerrada =
    !pendente &&
    concluidos.length > 0 &&
    (concluidos.at(-1)?.outcome
      ? encerra(concluidos.at(-1)!.outcome as FollowUpOutcome)
      : false);
  const reguaAcabou = !pendente && concluidos.length >= MAX_TOQUES;

  const atrasado = pendente ? new Date(pendente.dueAt) < new Date() : false;

  function agir(fn: () => Promise<void>) {
    setErro(null);
    startTransition(async () => {
      try {
        await fn();
        setNotas("");
        router.refresh();
      } catch (e) {
        setErro(e instanceof Error ? e.message : "Não foi possível salvar");
      }
    });
  }

  return (
    <div className="space-y-4">
      {pendente ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">
                Toque {pendente.step} de {MAX_TOQUES}
              </p>
              <p className="text-xs text-subtle">
                vence {dataCurta.format(new Date(pendente.dueAt))}
              </p>
            </div>
            <Badge tone={atrasado ? "danger" : "brand"}>
              {atrasado ? "Atrasado" : "Em dia"}
            </Badge>
          </div>

          <textarea
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            rows={2}
            placeholder="O que houve neste toque? (opcional)"
            className={`${fieldClasses} resize-y text-sm`}
          />

          <div>
            <p className="mb-2 text-xs text-subtle">Registrar desfecho:</p>
            <div className="flex flex-wrap gap-2">
              {OUTCOMES_EM_ORDEM.map((o) => {
                const fecha = encerra(o);
                return (
                  <button
                    key={o}
                    type="button"
                    disabled={pendendo}
                    onClick={() => agir(() => logFollowUp(pendente.id, o, notas))}
                    className={
                      o === "ENGAGED"
                        ? "rounded-lg bg-success-subtle px-3 py-1.5 text-xs font-medium text-success transition hover:brightness-105 disabled:opacity-50"
                        : o === "NOT_INTERESTED"
                          ? "rounded-lg bg-danger-subtle px-3 py-1.5 text-xs font-medium text-danger transition hover:brightness-105 disabled:opacity-50"
                          : "rounded-lg border border-border px-3 py-1.5 text-xs text-muted transition hover:bg-surface-hover hover:text-text disabled:opacity-50"
                    }
                    title={
                      fecha
                        ? "Encerra o follow-up"
                        : "Registra e agenda o próximo toque"
                    }
                  >
                    {ROTULO_OUTCOME[o]}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={pendendo}
            onClick={() => agir(() => stopFollowUp(contactId))}
            className="text-xs text-subtle underline-offset-2 hover:text-danger hover:underline disabled:opacity-50"
          >
            Encerrar sem registrar
          </button>
        </>
      ) : (
        <div className="rounded-xl border border-border p-4 text-center">
          {concluidos.length === 0 ? (
            <p className="text-sm text-muted">
              Nenhum follow-up ainda. Inicie a cadência de contato com este lead.
            </p>
          ) : (
            <p className="text-sm text-muted">
              {encerrada
                ? "Follow-up encerrado."
                : reguaAcabou
                  ? "Régua concluída (12 toques). Considere marcar o lead como perdido."
                  : "Sem toque pendente."}
            </p>
          )}
          <button
            type="button"
            disabled={pendendo}
            onClick={() => agir(() => startFollowUp(contactId))}
            className={buttonClasses("primary", "mt-3 disabled:opacity-60")}
          >
            {concluidos.length === 0 ? "Iniciar follow-up" : "Reiniciar follow-up"}
          </button>
        </div>
      )}

      {/* histórico */}
      {concluidos.length > 0 && (
        <div className="border-t border-border pt-3">
          <p className="mb-2 text-xs text-subtle">Histórico</p>
          <ul className="space-y-1">
            {concluidos.map((t) => (
              <li key={t.id} className="flex items-center gap-2 text-xs">
                <span className="w-10 shrink-0 text-subtle">#{t.step}</span>
                <span className="flex-1 text-muted">
                  {t.outcome ? ROTULO_OUTCOME[t.outcome as FollowUpOutcome] : "—"}
                </span>
                <span className="text-subtle">
                  {t.doneAt ? dataCurta.format(new Date(t.doneAt)) : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {erro && <p className="text-xs text-danger">{erro}</p>}
    </div>
  );
}
