import { exigirSocio } from "@/features/agency/guard";
import { contarFila } from "@/features/agency/queries";
import { getSettings } from "@/features/agency/settings";
import { AutoRefresh } from "@/features/agency/auto-refresh";
import { AgencyTabs } from "@/features/agency/tabs";

export default async function AgencyLayout({ children }: { children: React.ReactNode }) {
  await exigirSocio();
  const [naFila, ajustes] = await Promise.all([contarFila(), getSettings()]);

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      <AutoRefresh />
      <AgencyTabs naFila={naFila} />
      {ajustes.allPaused && (
        <p className="rounded-xl bg-danger-subtle px-4 py-3 text-sm text-danger">
          O time inteiro está pausado. Nenhum agente pega tarefa nem vende até você religar
          nos Ajustes.
        </p>
      )}
      {children}
    </div>
  );
}
