import AccountingShell from "@/components/accounting/AccountingShell";
import AccountCatalog from "@/components/accounting/AccountCatalog";
import AccountKeepers, { AdvancedConnections } from "@/components/accounting/AccountKeepers";
import BankConnectionsPanel from "@/components/accounting/BankConnectionsPanel";
import DriveStorage from "@/components/accounting/DriveStorage";
import SpendLimitCard from "@/components/accounting/SpendLimitCard";
import AdvanceRequestLimitCard from "@/components/accounting/AdvanceRequestLimitCard";
// Thiết lập (07/11/2026): the catalogue, then who keeps each company account and the one-form SePay connection; the full technical panel stays under "Nâng cao".
// 09/11/2026: then where documents are kept (the company's Google Drive, connected here).
export default function Page(){return <AccountingShell section="settings" ownerOnly><AccountCatalog/><SpendLimitCard/><AdvanceRequestLimitCard/><AccountKeepers/><DriveStorage/><AdvancedConnections><BankConnectionsPanel/></AdvancedConnections></AccountingShell>;}
