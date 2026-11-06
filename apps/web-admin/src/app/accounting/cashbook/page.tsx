import AccountingShell from "@/components/accounting/AccountingShell";
import Cashbook from "@/components/accounting/Cashbook";
// The old ACB cash book now sits under Thiết lập (it is retired at gate 5); its picture guide is still its own.
export default function Page(){return <AccountingShell section="settings" guide="cashbook" ownerOnly><Cashbook/></AccountingShell>;}
