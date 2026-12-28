import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { BackLink } from "@/features/agency/back-link";
import { exigirSocio } from "@/features/agency/guard";
import { OfferForm } from "@/features/agency/offer-form";
import { getOferta } from "@/features/agency/queries";

export default async function OfferPage({ params }: { params: Promise<{ id: string }> }) {
  await exigirSocio();
  const oferta = await getOferta((await params).id);
  if (!oferta) notFound();
  return (
    <div className="max-w-3xl space-y-5">
      <BackLink href="/dashboard/agency/catalog">Voltar para o catálogo</BackLink>
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{oferta.name}</h1>
        <p className="mt-1 text-sm text-muted">
          Versão {oferta.version}. Vendas já registradas mantêm o preço que tinham.
        </p>
      </div>
      <Card className="p-5">
        <OfferForm oferta={oferta} />
      </Card>
    </div>
  );
}
