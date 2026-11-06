import AccountingShell from "@/components/accounting/AccountingShell";
import BankReconciliation from "@/components/accounting/BankReconciliation";
// SUPER_ADMIN: Tiền công ty › Nhập sao kê & đối soát. The accountant: Biến động ACB › Sao kê công ty (read only).
export default function Page(){return <AccountingShell section="bank" ownerGuide><BankReconciliation/></AccountingShell>;}
