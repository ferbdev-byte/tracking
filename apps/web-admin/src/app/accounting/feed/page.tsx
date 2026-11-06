import AccountingShell from "@/components/accounting/AccountingShell";
import BankFeed from "@/components/accounting/BankFeed";
// "Biến động ACB" (07/11/2026): the keeper of a company account confirms its movements; the page explains itself, so no picture guide.
export default function Page() { return <AccountingShell section="feed" guide={false}><BankFeed /></AccountingShell>; }
