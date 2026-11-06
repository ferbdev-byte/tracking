import AccountingShell from "@/components/accounting/AccountingShell";
import Cashbook from "@/components/accounting/Cashbook";
// The old ACB cash book now sits under Tiền công ty (it is retired at gate 5); its picture guide is still its own.
export default function Page(){return <AccountingShell section="cashbook" guide="cashbook" ownerOnly><Cashbook/></AccountingShell>;}
