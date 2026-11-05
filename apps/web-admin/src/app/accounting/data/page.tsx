import AccountingShell from "@/components/accounting/AccountingShell";
import DataImport from "@/components/accounting/DataImport";
// "Chứng từ & dữ liệu" (master plan, Giai đoạn 2): the page explains itself step by step, so no picture guide here.
export default function Page() { return <AccountingShell section="data" guide={false}><DataImport /></AccountingShell>; }
