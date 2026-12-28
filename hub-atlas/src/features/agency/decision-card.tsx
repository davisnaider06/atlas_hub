"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge, fieldClasses } from "@/components/ui/field";
import { reenviarAviso, responder, type Resultado } from "./actions";
import type { Resposta } from "./answer";
import { Aviso } from "./form";
import { linkSeguro, nomeDoLead, ROTULO_DECISAO } from "./labels";
import type { DecisaoDaFila } from "./queries";

type Botao = {
  acao: Resposta;
  label: string;
  variant?: "primary" | "secondary" | "ghost";
  opcao?: string;
  /** abre o campo de texto antes de enviar */
  pede?: { rotulo: string; obrigatorio: boolean };
};

function botoesDe(d: DecisaoDaFila): Botao[] {
  if (d.options.length) {
    return d.options.map((opcao) => ({ acao: "option", label: opcao, opcao }));
  }
  if (d.type === "CUSTOMER") {
    return [
      { acao: "take", label: "Assumir", variant: "primary" },
      {
        acao: "return",
        label: "Orientar o agente",
        pede: { rotulo: "O que o agente deve responder ou fazer?", obrigatorio: true },
      },
      {
        acao: "decline",
        label: "Recusar cliente",
        variant: "ghost",
        pede: { rotulo: "Motivo (opcional)", obrigatorio: false },
      },
    ];
  }
  if (d.type === "STOPPED") {
    return [
      { acao: "resume", label: "Religar", variant: "primary" },
      { acao: "keep", label: "Deixar pausado" },
    ];
  }
  return [
    { acao: "approve", label: "Aprovar", variant: "primary" },
    ...(d.taskId
      ? [
          {
            acao: "adjust" as const,
            label: "Pedir ajuste",
            pede: { rotulo: "O que mudar?", obrigatorio: true },
          },
        ]
      : []),
    { acao: "reject", label: "Recusar", variant: "ghost" },
  ];
}

export function DecisionCard({ d, quando }: { d: DecisaoDaFila; quando: string }) {
  const [pendente, iniciar] = useTransition();
  const [r, setR] = useState<Resultado>({});
  const [aberto, setAberto] = useState<Botao | null>(null);
  const [nota, setNota] = useState("");

  const enviar = (b: Botao) =>
    iniciar(async () => setR(await responder(d.id, b.acao, { opcao: b.opcao, nota })));

  const link = linkSeguro(d.link);
  const urgente = d.type !== "APPROVAL";

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2 text-xs text-subtle">
        <Badge tone={d.type === "APPROVAL" ? "brand" : "danger"}>
          {ROTULO_DECISAO[d.type]}
        </Badge>
        <span>
          {d.agent.name} · {quando}
        </span>
      </div>

      <h2 className="mt-3 text-base font-semibold tracking-tight">{d.title}</h2>
      {d.detail && (
        <p className="mt-1.5 max-h-72 max-w-[75ch] overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed text-muted">
          {d.detail}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {d.lead && (
          <Link
            href={`/dashboard/agency/funnel/${d.lead.id}`}
            className="text-brand hover:underline"
          >
            Ver {nomeDoLead(d.lead)}
          </Link>
        )}
        {d.taskId && (
          <Link
            href={`/dashboard/agency/tasks/${d.taskId}`}
            className="text-brand hover:underline"
          >
            Ver tarefa
          </Link>
        )}
        {link ? (
          <a href={link} target="_blank" rel="noreferrer" className="text-brand hover:underline">
            Abrir entrega
          </a>
        ) : (
          d.link && <span className="break-all text-muted">Arquivo: {d.link}</span>
        )}
      </div>

      {aberto?.pede && (
        <label className="mt-4 block">
          <span className="mb-1.5 block text-sm font-medium">{aberto.pede.rotulo}</span>
          <textarea
            autoFocus
            rows={3}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            className={`${fieldClasses} resize-y`}
          />
        </label>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {aberto ? (
          <>
            <button
              type="button"
              disabled={pendente || (aberto.pede?.obrigatorio && !nota.trim())}
              onClick={() => enviar(aberto)}
              className={buttonClasses("primary")}
            >
              {aberto.label}
            </button>
            <button
              type="button"
              onClick={() => setAberto(null)}
              className={buttonClasses("ghost")}
            >
              Voltar
            </button>
          </>
        ) : (
          botoesDe(d).map((b) => (
            <button
              key={b.label}
              type="button"
              disabled={pendente}
              onClick={() => (b.pede ? setAberto(b) : enviar(b))}
              className={buttonClasses(b.variant ?? "secondary")}
            >
              {b.label}
            </button>
          ))
        )}
        <Aviso r={r} />
      </div>

      {urgente && !d.notifiedAt && d.notifyError && (
        <p className="mt-3 text-xs text-subtle">
          Não avisei no seu WhatsApp: {d.notifyError}{" "}
          <button
            type="button"
            disabled={pendente}
            onClick={() => iniciar(async () => setR(await reenviarAviso(d.id)))}
            className="text-brand hover:underline"
          >
            Tentar de novo
          </button>
        </p>
      )}
    </Card>
  );
}
