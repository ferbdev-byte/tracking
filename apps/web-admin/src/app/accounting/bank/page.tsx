import AccountingShell, { BankSubNav } from "@/components/accounting/AccountingShell";
import BankReconciliation from "@/components/accounting/BankReconciliation";
export default function Page(){return <AccountingShell section="bank" ownerGuide><BankSubNav current="bank"/><BankReconciliation/></AccountingShell>;}
