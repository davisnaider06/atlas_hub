import { Card } from "@/components/ui/card";
import { BackLink } from "@/features/agency/back-link";
import { exigirSocio } from "@/features/agency/guard";
import { OfferForm } from "@/features/agency/offer-form";

export default async function NewOfferPage() {
  await exigirSocio();
  return (
    <div className="max-w-3xl space-y-5">
      <BackLink href="/dashboard/agency/catalog">Voltar para o catálogo</BackLink>
      <h1 className="text-3xl font-semibold tracking-tight">Nova oferta</h1>
      <Card className="p-5">
        <OfferForm />
      </Card>
    </div>
  );
}
