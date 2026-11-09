import AccountingShell from "@/components/accounting/AccountingShell";
import CompanyMoney from "@/components/accounting/CompanyMoney";
// "Tiền công ty" (07/11/2026, SUPER_ADMIN): which account holds the company's money, and the owner's money pages.
export default function Page() { return <AccountingShell section="money" guide={false} ownerOnly><CompanyMoney /></AccountingShell>; }
