import AccountingShell from "@/components/accounting/AccountingShell";
import MoneyFlow from "@/components/accounting/MoneyFlow";
// "Dòng tiền" (B242, 25/12/2026): money in and out each day. Open to the accountant and the SUPER_ADMIN; the server decides what each sees.
export default function Page() { return <AccountingShell section="flow" guide={false}><MoneyFlow /></AccountingShell>; }
