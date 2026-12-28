"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const RAIZ = "/dashboard/agency";
const ABAS = [
  { href: RAIZ, label: "Fila" },
  { href: `${RAIZ}/team`, label: "Time" },
  { href: `${RAIZ}/tasks`, label: "Tarefas" },
  { href: `${RAIZ}/funnel`, label: "Funil" },
  { href: `${RAIZ}/catalog`, label: "Catálogo" },
  { href: `${RAIZ}/settings`, label: "Ajustes" },
];

export function AgencyTabs({ naFila }: { naFila: number }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Micro agency" className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
      <div className="flex w-fit rounded-full border border-border p-0.5">
        {ABAS.map((a) => {
          const ativa = a.href === RAIZ ? pathname === RAIZ : pathname.startsWith(a.href);
          return (
            <Link
              key={a.href}
              href={a.href}
              aria-current={ativa ? "page" : undefined}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm ${
                ativa
                  ? "bg-brand-subtle font-medium text-brand"
                  : "text-muted hover:text-text"
              }`}
            >
              {a.label}
              {a.href === RAIZ && naFila > 0 && (
                <span className="rounded-full bg-brand px-1.5 text-xs font-semibold tabular-nums text-brand-fg">
                  {naFila}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
