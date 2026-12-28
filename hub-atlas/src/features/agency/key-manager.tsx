"use client";

import { useState, useTransition } from "react";
import { buttonClasses } from "@/components/ui/button";
import { novaChave, revogarChave, type Resultado } from "./actions";
import { Aviso } from "./form";

export function KeyManager({ id, prefixo }: { id: string; prefixo: string | null }) {
  const [pendente, iniciar] = useTransition();
  const [r, setR] = useState<Resultado>({});
  const [copiada, setCopiada] = useState(false);

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        {prefixo
          ? `Chave ativa: começa com ${prefixo}. Gerar outra desliga a atual na hora.`
          : "Este agente ainda não tem chave, então não consegue falar com o Hub."}
      </p>
      {r.chave && (
        <div className="rounded-xl border border-brand-border bg-brand-subtle p-3">
          <p className="text-sm font-medium">Copie agora. Ela não aparece de novo.</p>
          <code className="mt-2 block break-all font-mono text-sm">{r.chave}</code>
          <button
            type="button"
            className={buttonClasses("secondary", "mt-3")}
            onClick={async () => {
              await navigator.clipboard.writeText(r.chave!);
              setCopiada(true);
            }}
          >
            {copiada ? "Copiada" : "Copiar"}
          </button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pendente}
          className={buttonClasses("secondary")}
          onClick={() => {
            if (prefixo && !confirm("A chave atual para de funcionar agora. Gerar outra?")) {
              return;
            }
            setCopiada(false);
            iniciar(async () => setR(await novaChave(id)));
          }}
        >
          {prefixo ? "Trocar chave" : "Gerar chave"}
        </button>
        {prefixo && (
          <button
            type="button"
            disabled={pendente}
            className={buttonClasses("ghost")}
            onClick={() => {
              if (!confirm("O agente perde o acesso ao Hub. Revogar?")) return;
              iniciar(async () => setR(await revogarChave(id)));
            }}
          >
            Revogar
          </button>
        )}
      </div>
      <Aviso r={r} />
    </div>
  );
}
