'use client';
import { useSurfaceMotion } from '@/hooks/useSurfaceMotion';

import { useState, useEffect, useRef } from 'react';
import { Camera, User, Calendar, Clock, ChevronRight, ChevronLeft, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { authFetch, getUserInfo } from '@/lib/auth';
import Image from 'next/image';
import { LucianFieldProofModal, FieldProofData } from '@/components/ui/LucianFieldProofModal';
import { StateBlock } from '@/components/calm/StateBlock';
import { Chip } from '@/components/calm/Chip';
import { SysHead } from '@/components/calm/sys/SysHead';
import VisualGuide from '@/components/guide/VisualGuide';
import '@/components/calm/sys/calm-sys.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface Employee {
  id: string;
  name: string;
  role: string;
  department?: string;
  avatarUrl?: string;
}

interface Checkin {
  id: string;
  deviceTime: string;
  latitude: number;
  longitude: number;
  imageUrl?: string;
  accuracy?: number;
}

export default function GalleryPage() {
  // ACCOUNTANT không có Thư viện ảnh (DECISIONS-2026-11-03 §2) → Kế toán
  const router = useRouter();
  useEffect(() => { if (getUserInfo()?.role === 'ACCOUNTANT') router.replace('/accounting'); }, [router]);

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<Employee | null>(null);
  const [userPhotos, setUserPhotos] = useState<Checkin[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [query, setQuery] = useState('');
  const motionScope = useRef<HTMLDivElement>(null);
  useSurfaceMotion(motionScope, !loading && !loadingPhotos, selectedUser?.id || 'gallery');
  const [selectedProofData, setSelectedProofData] = useState<FieldProofData | null>(null);

  // Load employee list (SH-260): lỗi chỉ console.error, roster rỗng không thông báo
  useEffect(() => {
    async function loadUsers() {
      try {
        const res = await authFetch(`${API_URL}/api/v1/admin/employees`);
        if (!res.ok) throw new Error('API Error');
        const data = await res.json();
        setEmployees(Array.isArray(data) ? data : data.employees || []);
      } catch (error) {
        console.error('Failed to load employees:', error);
      } finally {
        setLoading(false);
      }
    }
    loadUsers();
  }, []);

  // Load photos when a user is selected (SH-262): check-in HÔM NAY theo ngày trình duyệt, giữ check-in có imageUrl
  useEffect(() => {
    if (!selectedUser) return;
    async function loadPhotos() {
      setLoadingPhotos(true);
      setUserPhotos([]); // clear previous
      try {
        // Today's date in YYYY-MM-DD
        const today = new Date().toLocaleDateString('en-CA');
        if (!selectedUser?.id) return;
        const res = await authFetch(`${API_URL}/api/v1/admin/employees/${selectedUser.id}/history?date=${today}`);
        if (!res.ok) throw new Error('API Error');
        const data = await res.json();

        // Filter only checkins with images
        const checkinsWithPhotos = (data.checkins || []).filter((chk: any) => chk.imageUrl);
        setUserPhotos(checkinsWithPhotos);
      } catch (error) {
        console.error('Failed to load photos:', error);
      } finally {
        setLoadingPhotos(false);
      }
    }
    loadPhotos();
  }, [selectedUser]);

  // Mở ảnh (SH-265): /uploads/ → route local; còn lại GET /files/checkins/:id/url; lỗi → alert
  const openImage = async (checkin: Checkin) => {
    try {
      let fullUrl = '';
      if (checkin.imageUrl?.startsWith('/uploads/')) {
        const match = checkin.imageUrl.match(/\/uploads\/([^/]+)\/(.*)/);
        if (match) {
          fullUrl = `${API_URL}/api/v1/files/local/${match[1]}/${match[2]}`;
        }
      }

      if (!fullUrl) {
        const res = await authFetch(`${API_URL}/api/v1/files/checkins/${checkin.id}/url`);
        if (!res.ok) throw new Error('API Error');
        const data = await res.json();
        fullUrl = data.url.startsWith('/') ? `${API_URL}${data.url}` : data.url;
      }

      setSelectedProofData({
        employeeName: selectedUser?.name || 'Nhân viên',
        photoUrl: fullUrl,
        latitude: checkin.latitude,
        longitude: checkin.longitude,
        accuracy: checkin.accuracy,
        deviceTime: checkin.deviceTime,
      });
    } catch {
      alert('Lỗi khi tải ảnh');
    }
  };

  if (loading) {
    return (
      <div className="sys-page">
        <div className="sys-page-inner" style={{ maxWidth: 640 }}>
          <StateBlock kind="loading" title="Đang tải danh sách nhân viên…" lines={4} />
        </div>
      </div>
    );
  }

  const roster = employees.filter((emp) => emp.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div ref={motionScope} data-fp-motion-scope className="sys-page">
      <div className="sys-page-inner">
        <SysHead
          as="h2"
          title="Ảnh check-in hiện trường hôm nay"
          subtitle="Chọn một nhân viên để xem các lượt check-in có ảnh trong ngày; mở ảnh để xem chứng thực GPS, thời gian và ảnh."
          actions={<VisualGuide area="gallery" />}
        />

        <div className={`sys-gallery${selectedUser ? ' has-sel' : ''}`}>
          {/* SH-261: roster */}
          <aside className="sys-card sys-roster" aria-label="Danh sách nhân viên">
            <div>
              <h3 data-fp-motion="heading" className="sys-strong" style={{ margin: 0, fontSize: 14 }}>Thư viện ảnh hôm nay</h3>
              <div className="sys-caption">Chọn nhân viên để xem ảnh</div>
            </div>
            <div className="sys-field">
              <span className="sys-field-icon"><Search size={15} aria-hidden="true" /></span>
              <input
                type="search"
                aria-label="Tìm nhân viên"
                placeholder="Tìm nhân viên"
                value={query}
                onChange={e => setQuery(e.target.value)}
                className="sys-inp sys-inp--icon"
              />
            </div>
            <div className="sys-roster-list">
              {roster.map(emp => {
                const isSelected = selectedUser?.id === emp.id;
                return (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => setSelectedUser(emp)}
                    className="sys-emp"
                    aria-current={isSelected ? 'true' : undefined}
                    aria-label={`Xem ảnh của ${emp.name}`}
                  >
                    <span className="sys-av sys-av--md" aria-hidden="true">
                      {emp.avatarUrl ? (
                        <Image src={emp.avatarUrl.startsWith('http') ? emp.avatarUrl : `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}${emp.avatarUrl}`} alt="" fill className="object-cover" sizes="32px" />
                      ) : (
                        <User size={16} />
                      )}
                    </span>
                    <span className="sys-emp-text">
                      <span className="sys-emp-name">{emp.name}</span>
                      <span className="sys-caption sys-truncate" style={{ display: 'block' }}>{emp.department || 'Không phòng ban'}</span>
                    </span>
                    <ChevronRight size={16} aria-hidden="true" className="sys-muted" />
                  </button>
                );
              })}
            </div>
          </aside>

          {/* SH-263…SH-266: ảnh của nhân viên đã chọn */}
          <section className="sys-card sys-photos" aria-label="Ảnh của nhân viên đã chọn">
            {!selectedUser ? (
              <div className="sys-photos-empty">
                <Camera size={36} aria-hidden="true" className="sys-muted" />
                <strong>Chọn một nhân viên ở danh sách bên trái</strong>
                <span style={{ maxWidth: 420 }}>Chọn một nhân viên từ danh sách để xem toàn bộ lịch sử ảnh chụp check-in thực địa.</span>
              </div>
            ) : (
              <>
                <div className="sys-row">
                  <button
                    type="button"
                    onClick={() => setSelectedUser(null)}
                    className="calm-btn calm-btn--sm sys-btn-icon sys-only-mobile"
                    aria-label="Quay lại danh sách"
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h3 className="sys-strong" style={{ margin: 0, fontSize: 16, lineHeight: '24px' }}>{selectedUser.name}</h3>
                    <div className="sys-caption" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Calendar size={13} aria-hidden="true" /> Ngày hôm nay
                    </div>
                  </div>
                  <Chip tone="info">{userPhotos.length} ảnh</Chip>
                </div>

                {loadingPhotos ? (
                  <StateBlock kind="loading" title="Đang tải ảnh…" lines={3} />
                ) : userPhotos.length === 0 ? (
                  <div className="sys-photos-empty">
                    <strong>Chưa có ảnh chụp hôm nay</strong>
                    <span style={{ maxWidth: 420 }}>Nhân viên này chưa thực hiện lượt check-in kèm ảnh nào trong ngày hôm nay.</span>
                  </div>
                ) : (
                  <div data-fp-motion="cards" className="sys-photo-grid">
                    {userPhotos.map((photo) => {
                      const time = new Date(photo.deviceTime).toLocaleTimeString('vi-VN');
                      return (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() => openImage(photo)}
                          className="sys-photo"
                          aria-label={`Mở ảnh check-in lúc ${time}`}
                        >
                          {/* Ô giữ chỗ: không thumbnail cho tới khi mở ảnh (URL ký) — như hôm nay */}
                          <Camera size={28} aria-hidden="true" />
                          <span className="sys-photo-time sys-mono">
                            <Clock size={12} aria-hidden="true" />
                            {time}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>

      {/* SH-251: modal chứng thực 3 yếu tố */}
      <LucianFieldProofModal
        isOpen={!!selectedProofData}
        onClose={() => setSelectedProofData(null)}
        data={selectedProofData}
      />
    </div>
  );
}
