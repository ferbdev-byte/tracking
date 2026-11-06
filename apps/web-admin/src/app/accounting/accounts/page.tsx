import AccountingShell from "@/components/accounting/AccountingShell";
import AccountCatalog from "@/components/accounting/AccountCatalog";
import AccountKeepers, { AdvancedConnections } from "@/components/accounting/AccountKeepers";
import BankConnectionsPanel from "@/components/accounting/BankConnectionsPanel";
// Thiết lập (07/11/2026): the catalogue, then who keeps each company account and the one-form SePay connection; the full technical panel stays under "Nâng cao".
export default function Page(){return <AccountingShell section="settings" ownerOnly><AccountCatalog/><AccountKeepers/><AdvancedConnections><BankConnectionsPanel/></AdvancedConnections></AccountingShell>;}
