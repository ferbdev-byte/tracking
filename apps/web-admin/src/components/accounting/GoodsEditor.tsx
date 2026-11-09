"use client";
import { useEffect, useState } from "react";
import { money, dateLabel, inputStyle } from "./types";
import { digitsOnly, groupDigits } from "./entryForm";
import { GOODS_UNITS, MAX_GOODS_LINES, emptyRow, goodsProblems, goodsTotal, lastPrice, lineAmount, sideOf, tonnes, type GoodsRow, type RecentGoods } from "./goodsForm";

type Req = (path: string, options?: RequestInit) => Promise<Response>;

/**
 * "Hàng hóa (số kg × đơn giá)" on a sale or a purchase (owner 09/11/2026). Optional: without lines the amount is typed as
 * before. With lines the amount is their sum, so it can never disagree with the weight. Each item offers its last selling
 * (or buying) price as the default and shows the date of that price, so "hôm nay 15k, mai 16k" is a choice in one tap.
 */
export default function GoodsEditor({ kind, rows, onChange, disabled, uid, showErrors, request }: {
  kind: string; rows: GoodsRow[]; onChange: (rows: GoodsRow[]) => void; disabled: boolean; uid: string; showErrors: boolean; request: Req;
}) {
  const [recent, setRecent] = useState<RecentGoods[]>([]);
  useEffect(() => {
    let live = true;
    request("/goods/recent").then((r) => r.json()).then((d) => live && setRecent(Array.isArray(d.data) ? d.data : [])).catch(() => undefined);
    return () => { live = false; };
  }, [request]);
  const problems = goodsProblems(rows);
  const total = goodsTotal(rows);
  const word = sideOf(kind) === "sell" ? "bán" : "mua";
  const setRow = (i: number, patch: Partial<GoodsRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  /** Choosing a known item fills its unit and last price when the price is still empty. */
  const pickName = (i: number, name: string) => {
    const last = lastPrice(recent, name, kind);
    setRow(i, { name, ...(last && !rows[i].unitPrice ? { unitPrice: last.price, unit: last.unit } : {}) });
  };

  if (!rows.length)
    return (
      <div>
        <button type="button" className="acct-btn acct-btn--sm" disabled={disabled} onClick={() => onChange([emptyRow()])}>
          + Ghi theo hàng hóa (số kg × đơn giá)
        </button>
        <p className="acct-hint">Ví dụ {word} 1 tấn sắt giá 15.000 đ/kg: ghi 1.000 kg × 15.000 đ, số tiền tự tính 15.000.000 đ. Giá mỗi ngày lưu riêng theo từng lần {word}.</p>
      </div>
    );

  return (
    <fieldset className="acct-fieldset" style={{ margin: 0 }}>
      <legend>Hàng hóa {word} (số tiền = tổng các dòng)</legend>
      <datalist id={`${uid}-goods-list`}>{recent.map((g) => <option key={g.name} value={g.name} />)}</datalist>
      <div className="grid gap-3">
        {rows.map((r, i) => {
          const last = lastPrice(recent, r.name, kind);
          const amount = lineAmount(r);
          const bad = showErrors ? problems[i] : undefined;
          return (
            <div key={i} className="acct-goods-row" role="group" aria-label={`Dòng hàng ${i + 1}`}>
              <div className="acct-goods-name">
                <label htmlFor={`${uid}-g${i}-name`} className="acct-label">Tên hàng</label>
                <input id={`${uid}-g${i}-name`} list={`${uid}-goods-list`} value={r.name} maxLength={100} disabled={disabled} placeholder="Ví dụ: Sắt phế liệu"
                  aria-invalid={bad ? true : undefined} onChange={(e) => pickName(i, e.target.value)} className={inputStyle} />
              </div>
              <div>
                <label htmlFor={`${uid}-g${i}-q`} className="acct-label">Số lượng</label>
                <div className="flex gap-2">
                  <input id={`${uid}-g${i}-q`} inputMode="decimal" autoComplete="off" value={r.quantity} maxLength={16} disabled={disabled} placeholder="1.000"
                    aria-invalid={bad ? true : undefined} onChange={(e) => setRow(i, { quantity: e.target.value })} className={inputStyle} style={{ minWidth: 0 }} />
                  <select aria-label="Đơn vị" value={r.unit} disabled={disabled} onChange={(e) => setRow(i, { unit: e.target.value })} className={inputStyle} style={{ width: 88 }}>
                    {GOODS_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
                <p className="acct-caption" style={{ margin: "4px 0 0" }}>{tonnes(r) || (r.unit === "kg" ? "1 tấn = 1.000 kg" : "")}</p>
              </div>
              <div>
                <label htmlFor={`${uid}-g${i}-p`} className="acct-label">Đơn giá (đ/{r.unit})</label>
                <input id={`${uid}-g${i}-p`} inputMode="numeric" autoComplete="off" value={groupDigits(r.unitPrice)} maxLength={16} disabled={disabled} placeholder="15.000"
                  aria-invalid={bad ? true : undefined} onChange={(e) => setRow(i, { unitPrice: digitsOnly(e.target.value).slice(0, 12) })} className={inputStyle} />
                {last && (
                  <p className="acct-caption" style={{ margin: "4px 0 0" }}>
                    Lần {word} trước: {money(last.price)}/{last.unit} ({dateLabel(last.date)})
                    {last.price !== r.unitPrice && <> · <button type="button" className="acct-link" disabled={disabled} onClick={() => setRow(i, { unitPrice: last.price, unit: last.unit })}>Dùng giá này</button></>}
                  </p>
                )}
              </div>
              <div className="acct-goods-sum">
                <span className="acct-label" aria-hidden="true">Thành tiền</span>
                <strong className="acct-money" aria-label={`Thành tiền dòng ${i + 1}`}>{amount ? money(amount) : "—"}</strong>
                <button type="button" className="acct-link" disabled={disabled} onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label={`Bỏ dòng hàng ${i + 1}`}>Bỏ dòng</button>
              </div>
              {bad && <p className="acct-error" style={{ gridColumn: "1 / -1", margin: 0 }}>{bad}</p>}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <button type="button" className="acct-btn acct-btn--sm" disabled={disabled || rows.length >= MAX_GOODS_LINES} onClick={() => onChange([...rows, emptyRow(rows[rows.length - 1]?.unit)])}>+ Thêm dòng hàng</button>
        <p style={{ margin: 0 }} aria-live="polite">Tổng: <strong className="acct-money">{total ? money(total) : "chưa đủ số"}</strong></p>
      </div>
    </fieldset>
  );
}
