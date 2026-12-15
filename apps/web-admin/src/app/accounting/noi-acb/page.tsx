import AccountingShell from "@/components/accounting/AccountingShell";
import SepayGuide from "@/components/accounting/SepayGuide";
// B116 GĐ1 Thiết lập › Nối ACB tự động: how the SUPER_ADMIN connects SePay themselves. Explains only; nothing is switched on here.
export default function Page(){return <AccountingShell section="sepay" ownerOnly guide={false}><SepayGuide/></AccountingShell>;}
