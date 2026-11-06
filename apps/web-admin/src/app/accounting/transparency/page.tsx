import AccountingShell from "@/components/accounting/AccountingShell";
import Transparency from "@/components/accounting/Transparency";
// "Minh bạch thu chi" (DAC-TA-WEB-CAP-CAO.md, bước 4): SUPER_ADMIN only; the page explains itself in one line, no picture guide.
export default function Page() { return <AccountingShell section="transparency" ownerOnly guide={false}><Transparency /></AccountingShell>; }
