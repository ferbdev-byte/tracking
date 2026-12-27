// B254: Wi-Fi công ty trên web: nhãn "dùng cho ai", địa chỉ bộ phát rút gọn, và bảng nằm trong tab Lịch ca. Dữ liệu mẫu.
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { shortBssid, wifiForLabel } from '../src/components/calm/org/companyWifiLogic';

assert.equal(wifiForLabel('ALL'), 'Tất cả');
assert.equal(wifiForLabel('OFFICE'), 'Văn phòng');
assert.equal(wifiForLabel('ACCOUNTANT'), 'Kế toán');
assert.equal(wifiForLabel('KHAC'), 'KHAC', 'an unknown value is shown as it is');

assert.equal(shortBssid('aa:bb:cc:00:00:01'), '…00:00:01', 'only the tail of the hardware address is shown');
assert.equal(shortBssid('lạ'), 'lạ', 'a value of another shape is left alone');

const root = path.resolve(__dirname, '../src/components/calm/org');
const view = fs.readFileSync(path.join(root, 'AccountsPageView.tsx'), 'utf8');
const schedule = view.slice(view.indexOf("activeTab === 'SCHEDULE'"));
assert.ok(schedule.indexOf('<SitesPanel') > 0 && schedule.indexOf('<CompanyWifiPanel />') > schedule.indexOf('<SitesPanel'), 'the panel sits under Công trình in the Lịch ca tab');

const panel = fs.readFileSync(path.join(root, 'CompanyWifiPanel.tsx'), 'utf8');
assert.ok(panel.includes('/api/v1/admin/company-wifi') && panel.includes("method: 'DELETE'"), 'lists and removes through the admin route');

console.log('company-wifi-panel: ok');
