"use client";

import Link from "next/link";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { WhatsAppButton } from "@/features/whatsapp/whatsapp-button";
import { logFollowUp } from "./actions";
import { OUTCOMES_EM_ORDEM, ROTULO_OUTCOME, encerra } from "./cadence";

type Item = {
  id: string;
  step: number;
  dueAt: Date;
  contact: { id: string; name: string; company: string | null; phone: string | null };
};

/**
 * Linha compacta de follow-up (usada no modal e na rotina): nome do lead,
 * WhatsApp, e os botões de desfecho que registram e agendam o próximo toque.
 */
export function FollowUpQuick({ item }: { item: Item }) {
  const router = useRouter();
  const [pendendo, startTransition] = useTransition();
  const atrasado = new Date(item.dueAt) < new Date();

  function registrar(outcome: string) {
    startTransition(async () => {
      await logFollowUp(item.id, outcome);
      router.refresh();
    });
  }

  return (
    <li className="rounded-xl border border-border p-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Link
            href={`/dashboard/leads/${item.contact.id}`}
            className="truncate text-sm font-medium hover:text-brand"
          >
            {item.contact.name}
          </Link>
          <p className="truncate text-xs text-subtle">
            Toque {item.step}
            {atrasado ? " · atrasado" : ""}
            {item.contact.company ? ` · ${item.contact.company}` : ""}
          </p>
        </div>
        <WhatsAppButton
          telefone={item.contact.phone}
          nome={item.contact.name}
          variante="icone"
        />
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {OUTCOMES_EM_ORDEM.map((o) => (
          <button
            key={o}
            type="button"
            disabled={pendendo}
            onClick={() => registrar(o)}
            className={
              o === "ENGAGED"
                ? "rounded-lg bg-success-subtle px-2.5 py-1 text-xs font-medium text-success disabled:opacity-50"
                : o === "NOT_INTERESTED"
                  ? "rounded-lg bg-danger-subtle px-2.5 py-1 text-xs font-medium text-danger disabled:opacity-50"
                  : "rounded-lg border border-border px-2.5 py-1 text-xs text-muted hover:bg-surface-hover hover:text-text disabled:opacity-50"
            }
            title={encerra(o) ? "Encerra o follow-up" : "Registra e agenda o próximo"}
          >
            {ROTULO_OUTCOME[o]}
          </button>
        ))}
      </div>
    </li>
  );
}
