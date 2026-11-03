import AccountingShell from "@/components/accounting/AccountingShell";
import AccountCatalog from "@/components/accounting/AccountCatalog";
import BankConnectionsPanel from "@/components/accounting/BankConnectionsPanel";
export default function Page(){return <AccountingShell section="settings"><AccountCatalog/><BankConnectionsPanel/></AccountingShell>;}
