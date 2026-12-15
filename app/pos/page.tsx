import { AppShell } from "@/components/layout/AppShell";
import { PosTerminal } from "@/components/pos/PosTerminal";

export default function PosPage() {
  return (
    <AppShell title="Kasir POS" subtitle="Point of Sale &amp; Scanner Barcode">
      <PosTerminal />
    </AppShell>
  );
}
