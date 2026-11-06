import AccountingShell, { BankSubNav } from "@/components/accounting/AccountingShell";
import BankWorklist from "@/components/accounting/BankWorklist";
export default function Page(){return <AccountingShell section="bank" guide="worklist" ownerOnly><BankSubNav current="worklist"/><BankWorklist/></AccountingShell>;}
