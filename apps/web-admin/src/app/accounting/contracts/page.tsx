import AccountingShell from "@/components/accounting/AccountingShell";
import Contracts from "@/components/accounting/Contracts";
// "Hợp đồng" (DAC-TA-WEB-CAP-CAO.md, bước 2): the page explains itself in one line, so no picture guide here.
export default function Page() { return <AccountingShell section="contracts" guide={false}><Contracts /></AccountingShell>; }
