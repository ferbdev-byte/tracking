import AccountingShell, { BankSubNav } from "@/components/accounting/AccountingShell";
import BankReconciliation from "@/components/accounting/BankReconciliation";
export default function Page(){return <AccountingShell section="bank" ownerOnly><BankSubNav current="bank"/><BankReconciliation/></AccountingShell>;}
