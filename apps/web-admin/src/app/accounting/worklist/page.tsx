import AccountingShell from "@/components/accounting/AccountingShell";
import BankWorklist from "@/components/accounting/BankWorklist";
// Tiền công ty › Sao kê cần xử lý (SUPER_ADMIN).
export default function Page(){return <AccountingShell section="worklist" guide="worklist" ownerOnly><BankWorklist/></AccountingShell>;}
