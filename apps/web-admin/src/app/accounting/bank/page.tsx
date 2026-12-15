import AccountingShell from "@/components/accounting/AccountingShell";
import BankReconciliation from "@/components/accounting/BankReconciliation";
import BigSpendPanel from "@/components/accounting/BigSpendPanel";
// SUPER_ADMIN: Tiền công ty › Nhập sao kê & đối soát. The accountant: Biến động ACB › Sao kê công ty (read only).
// B116 GĐ1: the owner first sees large money out with no approval (the panel renders nothing for anyone else).
export default function Page(){return <AccountingShell section="bank" ownerGuide><BigSpendPanel/><BankReconciliation/></AccountingShell>;}
