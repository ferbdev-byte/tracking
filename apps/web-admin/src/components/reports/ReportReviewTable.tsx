'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { filterReportRows, needsReportReview, ReportRow, ReportSort, ReviewFilter } from '../../lib/reportReview';
import '../calm/hr/calm-hr.css';

const filters: [ReviewFilter, string][] = [['all', 'Tất cả'], ['review', 'Cần đối soát'], ['late', 'Có lượt vào trễ'], ['absence', 'Vắng chưa có phép ghi nhận'], ['end', 'Kiểm tra kết thúc ca']];
const number = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 1 });

/**
 * LR-094…107 · HR-RP › Tổng quan › panel Đối soát + bảng chi tiết. Giữ nguyên cách đọc `row.key/label/code`
 * (LR-103/098/099 ĐANG HỎNG — không sửa; → LR-C01). Ba thẻ lối tắt và chip lọc dùng chung một state (GỘP LR-096/100).
 */
export default function ReportReviewTable({ rows, groupBy }: { rows: ReportRow[]; groupBy: 'user' | 'team' | 'department' }) {
  const [query, setQuery] = useState(''), [filter, setFilter] = useState<ReviewFilter>('all'), [sort, setSort] = useState<ReportSort>('hours'), [limit, setLimit] = useState(20);
  const table = useRef<HTMLElement>(null);
  const filtered = useMemo(() => filterReportRows(rows, query, filter, sort), [rows, query, filter, sort]);
  useEffect(() => setLimit(20), [rows, query, filter, sort]);
  const unit = groupBy === 'user' ? 'nhân viên' : groupBy === 'team' ? 'đội nhóm' : 'phòng ban';
  const unitTitle = unit === 'nhân viên' ? 'Nhân viên' : unit === 'đội nhóm' ? 'Đội nhóm' : 'Phòng ban';
  const reviewCount = rows.filter(needsReportReview).length;
  const shortcuts: [ReviewFilter, string, string][] = [['end', 'Kiểm tra kết thúc ca', 'forgotEndShiftDays'], ['absence', 'Vắng chưa có phép ghi nhận', 'unauthorizedLeaveDays'], ['late', 'Có lượt vào ca trễ', 'lateCount']];
  const choose = (value: ReviewFilter) => { setFilter(value); setQuery(''); table.current?.scrollIntoView({ behavior: 'auto', block: 'start' }); };
  const clear = () => { setQuery(''); setFilter('all'); };
  return (
    <section aria-label="Đối soát báo cáo" className="hr-stack">
      <div className="hr-card hr-card--pad">
        <div className="hr-row">
          <div style={{ flex: '1 1 320px', minWidth: 0 }}>
            <h2 className="hr-h2">Những mục cần xem trước</h2>
            <p className="hr-sub">{reviewCount ? `${reviewCount} ${unit} có số liệu cần đối soát trong kỳ.` : 'Chưa có mục nào cần đối soát theo dữ liệu của kỳ này.'} Kiểm tra tại Bảng công trước khi chốt kỳ.</p>
          </div>
          <button type="button" className="calm-btn" onClick={() => choose('review')}>Xem mục cần đối soát</button>
        </div>
        <div className="hr-tiles">
          {shortcuts.map(([value, label, field]) => {
            const count = rows.filter(row => Number(row[field as keyof ReportRow]) > 0).length;
            return (
              <button key={value} type="button" className="hr-tile" onClick={() => choose(value)} aria-pressed={filter === value}>
                <span className="hr-tile-label">{label}</span>
                <span className="hr-mono hr-tile-value">{count}<span className="hr-tile-unit">{unit}</span></span>
              </button>
            );
          })}
        </div>
        <p className="hr-note">Một {unit} có thể xuất hiện ở nhiều mục. Các dấu hiệu này cần kiểm tra, chưa phải kết luận vi phạm.</p>
      </div>
      <section ref={table} id="detail" aria-labelledby="hr-report-detail-title" className="hr-card hr-card--pad" style={{ scrollMarginTop: 16 }}>
        <div className="hr-row">
          <h2 id="hr-report-detail-title" className="hr-h2" style={{ flex: '1 1 200px' }}>Chi tiết theo {unit}</h2>
          <span role="status" className="calm-chip calm-chip--mute">{filtered.length}/{rows.length} {unit}</span>
        </div>
        <div className="hr-row">
          <label className="hr-search" style={{ flexBasis: 240 }}>
            <Search size={16} aria-hidden="true" />
            <input type="search" aria-label="Tìm trong báo cáo tổng hợp" value={query} onChange={event => setQuery(event.target.value)} placeholder={`Tìm ${unit}, mã hoặc phòng ban…`} />
          </label>
          <label className="hr-field">
            <span className="hr-note">Sắp xếp</span>
            <select aria-label="Sắp xếp báo cáo" className="hr-input hr-input--select" style={{ minWidth: 200 }} value={sort} onChange={event => setSort(event.target.value as ReportSort)}>
              <option value="hours">Giờ làm nhiều nhất</option>
              <option value="name">Tên A–Z</option>
              <option value="late">Lượt vào trễ nhiều nhất</option>
            </select>
          </label>
        </div>
        <div className="hr-row" style={{ gap: 8 }}>
          <div className="hr-chips" role="group" aria-label="Lọc trường hợp báo cáo">
            {filters.map(([value, label]) => (
              <button type="button" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>
            ))}
          </div>
          {(query || filter !== 'all') && <button type="button" className="hr-link" onClick={clear}>Xóa bộ lọc</button>}
        </div>
        {!filtered.length ? (
          <div className="hr-empty-inline">
            <p className="hr-empty-inline-title" style={{ margin: 0 }}>Không có kết quả phù hợp</p>
            <p className="hr-empty-inline-text" style={{ margin: 0 }}>Thử đổi từ khóa hoặc xóa bộ lọc. Tổng quan phía trên vẫn là số liệu toàn kỳ.</p>
            <button type="button" className="calm-btn calm-btn--sm" onClick={clear}>Hiện tất cả {unit}</button>
          </div>
        ) : (
          <div className="hr-table-wrap">
            <table className="hr-table hr-table--review">
              <caption className="hr-sr-only">Tổng hợp theo {unit}; các chỉ số dựa trên kỳ đã chọn</caption>
              <thead>
                <tr>
                  <th scope="col">{unitTitle}</th>
                  <th scope="col" className="hr-num">Ngày công</th>
                  <th scope="col" className="hr-num">Giờ làm</th>
                  <th scope="col" className="hr-num">Tăng ca (giờ)</th>
                  <th scope="col">Cần đối soát / chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, limit).map(row => (
                  <tr key={row.key}>
                    <th scope="row">
                      <span className="hr-rowbtn-title">{row.label}</span>
                      <span className="hr-note">{groupBy === 'user' ? [row.code, row.department].filter(Boolean).join(' · ') : `${row.memberCount ?? 0} thành viên`}</span>
                    </th>
                    <td className="hr-mono hr-num">{number(row.totalWorkDays)}</td>
                    <td className="hr-mono hr-num">{number(row.totalWorkHours)}</td>
                    <td className="hr-mono hr-num">{number(row.totalOvertimeHours)}</td>
                    <td style={{ maxWidth: 320 }}>
                      {row.forgotEndShiftDays > 0 && <span className="hr-amber">Kiểm tra kết thúc ca: {row.forgotEndShiftDays} ngày</span>}
                      {row.unauthorizedLeaveDays > 0 && <span className="hr-amber">Vắng chưa có phép ghi nhận: {row.unauthorizedLeaveDays} ngày</span>}
                      {row.lateCount > 0 && <span className="hr-amber">Vào ca trễ: {row.lateCount} lượt</span>}
                      {!needsReportReview(row) && <span className="hr-note" style={{ display: 'block' }}>Chưa có mục cần đối soát</span>}
                      <details className="hr-details">
                        <summary>Xem đủ chỉ số</summary>
                        <div className="hr-note hr-metrics">
                          <span>Đúng giờ: {row.onTimeRate}%</span>
                          <span>Nghỉ phép đã duyệt: {number(row.approvedLeaveDays)} ngày</span>
                          <span>Vào ca trễ: {row.lateCount} lượt</span>
                          <span>Kiểm tra kết thúc ca: {row.forgotEndShiftDays} ngày</span>
                          <span>Vắng chưa có phép ghi nhận: {row.unauthorizedLeaveDays} ngày</span>
                        </div>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {filtered.length > limit && <div><button type="button" className="calm-btn" onClick={() => setLimit(value => value + 20)}>Xem thêm {Math.min(20, filtered.length - limit)} {unit}</button></div>}
        <p className="hr-note">Bộ lọc chỉ thay đổi danh sách này. Xuất Excel lấy toàn bộ kỳ và cách phân nhóm đã chọn.</p>
      </section>
    </section>
  );
}
