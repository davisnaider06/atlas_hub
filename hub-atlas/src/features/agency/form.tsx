"use client";

import { useState, useTransition } from "react";
import { buttonClasses } from "@/components/ui/button";
import type { Resultado } from "./actions";

/** Mensagem de retorno de uma action, lida em voz alta por leitor de tela. */
export function Aviso({ r }: { r: Resultado }) {
  if (r.erro) {
    return (
      <p role="alert" className="text-sm text-danger">
        {r.erro}
      </p>
    );
  }
  return r.ok ? (
    <p role="status" className="text-sm text-success">
      {r.ok}
    </p>
  ) : null;
}

/**
 * Formulário ligado a uma action que devolve { erro } ou { ok }.
 *
 * Usa onSubmit em vez de `action=` porque o React limpa os campos depois de uma
 * form action, e a pessoa perderia o que digitou quando a action devolve erro.
 */
export function ActionForm({
  action,
  submitLabel,
  limparAoSalvar = false,
  className = "space-y-4",
  children,
}: {
  action: (anterior: Resultado, fd: FormData) => Promise<Resultado>;
  submitLabel: string;
  limparAoSalvar?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const [pendente, iniciar] = useTransition();
  const [r, setR] = useState<Resultado>({});

  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        iniciar(async () => {
          // quando a action redireciona, não há retorno
          const resposta = (await action({}, fd)) ?? {};
          setR(resposta);
          if (limparAoSalvar && resposta.ok) form.reset();
        });
      }}
    >
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pendente} className={buttonClasses("primary")}>
          {pendente ? "Salvando..." : submitLabel}
        </button>
        <Aviso r={r} />
      </div>
    </form>
  );
}

/** Botão que dispara uma action e mostra o erro ao lado, se houver. */
export function ActionButton({
  action,
  variant = "secondary",
  confirmar,
  children,
}: {
  action: () => Promise<Resultado>;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  confirmar?: string;
  children: React.ReactNode;
}) {
  const [pendente, iniciar] = useTransition();
  const [r, setR] = useState<Resultado>({});
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pendente}
        className={buttonClasses(variant)}
        onClick={() => {
          if (confirmar && !confirm(confirmar)) return;
          iniciar(async () => setR(await action()));
        }}
      >
        {children}
      </button>
      <Aviso r={r} />
    </span>
  );
}
