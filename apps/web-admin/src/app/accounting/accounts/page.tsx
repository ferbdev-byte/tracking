import Link from "next/link";
import AccountingShell from "@/components/accounting/AccountingShell";
import AccountCatalog from "@/components/accounting/AccountCatalog";
import BankConnectionsPanel from "@/components/accounting/BankConnectionsPanel";
export default function Page(){return <AccountingShell section="settings" ownerOnly><nav aria-label="Thiết lập khác" className="acct-seg" style={{ alignSelf: "flex-start" }}><Link href="/accounting/guide">Hướng dẫn</Link><Link href="/accounting/cashbook">Sổ quỹ ACB (cũ)</Link></nav><AccountCatalog/><BankConnectionsPanel/></AccountingShell>;}
