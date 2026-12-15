import AccountingShell from "@/components/accounting/AccountingShell";
import FundingRounds from "@/components/accounting/FundingRounds";
// B116 GĐ1 Đợt nạp: SUPER_ADMIN under Tiền công ty; the accountant under Biến động ACB, read only (the server sends them the running round only).
export default function Page(){return <AccountingShell section="rounds" guide={false}><FundingRounds/></AccountingShell>;}
