"use client";

import { useState } from "react";
import { buttonClasses } from "@/components/ui/button";
import { fieldClasses } from "@/components/ui/field";
import { IconPlus, IconTrash } from "@/components/ui/icons";
import type { Parametro } from "./labels";

/** Lista livre de parâmetros: cada agente tem os seus e eles mudam toda semana. */
export function ParamsEditor({ iniciais }: { iniciais: Parametro[] }) {
  const [linhas, setLinhas] = useState(() =>
    iniciais.map((p, i) => ({ ...p, chave: i })),
  );
  const [proxima, setProxima] = useState(iniciais.length);

  return (
    <div className="space-y-3">
      {linhas.map((l) => (
        <div key={l.chave} className="grid gap-2 sm:grid-cols-[14rem_1fr_auto]">
          <input
            name="paramLabel"
            aria-label="Nome do parâmetro"
            placeholder="Nome"
            defaultValue={l.label}
            className={`${fieldClasses} self-start`}
          />
          <textarea
            name="paramValue"
            aria-label={`Valor de ${l.label || "parâmetro"}`}
            placeholder="A definir"
            rows={1}
            defaultValue={l.value}
            className={`${fieldClasses} field-sizing-content resize-y`}
          />
          <button
            type="button"
            aria-label={`Remover ${l.label || "parâmetro"}`}
            onClick={() => setLinhas((a) => a.filter((x) => x.chave !== l.chave))}
            className="grid size-10 place-items-center self-start rounded-md text-subtle hover:bg-surface-hover hover:text-danger"
          >
            <IconTrash className="size-4" />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => {
          setLinhas((a) => [...a, { label: "", value: "", chave: proxima }]);
          setProxima((n) => n + 1);
        }}
        className={buttonClasses("secondary")}
      >
        <IconPlus className="size-4" />
        Adicionar parâmetro
      </button>
    </div>
  );
}
