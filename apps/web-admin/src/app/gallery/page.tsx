'use client';
import { useSurfaceMotion } from '@/hooks/useSurfaceMotion';

import { useState, useEffect, useRef } from 'react';
import { Camera, Image as ImageIcon, User, Calendar, Clock, ChevronRight, Loader2 } from 'lucide-react';
import { authFetch } from '@/lib/auth';
import Image from 'next/image';
import { LucianFieldProofModal, FieldProofData } from '@/components/ui/LucianFieldProofModal';
import { EmptyState } from '@/components/ui/EmptyState3D';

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
  const [search, setSearch] = useState('');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const motionScope = useRef<HTMLDivElement>(null);
  const [selectedUser, setSelectedUser] = useState<Employee | null>(null);
  const [userPhotos, setUserPhotos] = useState<Checkin[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  useSurfaceMotion(motionScope, !loading && !loadingPhotos, selectedUser?.id || 'gallery');
  const [selectedProofData, setSelectedProofData] = useState<FieldProofData | null>(null);

  // Load employee list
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

  // Load photos when a user is selected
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
        const checkinsWithPhotos = (data.checkins || []).filter((chk: Checkin) => chk.imageUrl);
        setUserPhotos(checkinsWithPhotos);
      } catch (error) {
        console.error('Failed to load photos:', error);
      } finally {
        setLoadingPhotos(false);
      }
    }
    loadPhotos();
  }, [selectedUser]);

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
      <div className="flex h-[calc(100vh-64px)] items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[var(--fp-accent)]" />
      </div>
    );
  }

  return (
    <div ref={motionScope} data-fp-motion-scope className="fp-gallery flex flex-col flex-1 min-h-0 w-full overflow-hidden bg-[var(--fp-bg-base)]">
      <section className="fp-gallery-heading"><div><span className="fp-eyebrow">FIELD ARCHIVE / 02</span><h1>Khoảnh khắc thực địa<span>.</span></h1><p>Ảnh check-in hôm nay, được sắp xếp theo từng thành viên.</p></div><div className="fp-archive-mark" aria-hidden="true"><Camera size={30} /><span>F / P</span></div></section>
      <div className="fp-gallery-body flex flex-1 flex-col md:flex-row min-h-0 w-full overflow-hidden">
        {/* Sidebar - User List */}
        <div className={`fp-album-list w-full md:w-[280px] shrink-0 border-r border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex-col h-full overflow-hidden ${selectedUser ? 'hidden md:flex' : 'flex'}`}>
          <div className="p-4 border-b border-[var(--fp-border)] shrink-0">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <ImageIcon className="text-[var(--fp-accent)]" size={20} />
              Thư viện ảnh hôm nay
            </h2>
            <p className="text-sm text-[var(--fp-text-muted)] mt-1">{employees.length} thành viên trong danh sách</p>
            <input aria-label="Tìm thành viên trong thư viện" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Tìm tên thành viên…" className="fp-gallery-search" />
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {employees.filter(emp => emp.name.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi'))).map(emp => {
              const isSelected = selectedUser?.id === emp.id;
              return (
                <button
                  key={emp.id}
                  onClick={() => setSelectedUser(emp)}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl transition-all text-left mb-1 ${
                    isSelected 
                      ? 'bg-[var(--fp-bg-hover)] ring-1 ring-[var(--fp-border-strong)]' 
                      : 'hover:bg-[var(--fp-bg-hover)]'
                  }`}
                >
                  <div className="w-10 h-10 rounded-full bg-[var(--fp-bg-base)] border border-[var(--fp-border)] flex items-center justify-center shrink-0 relative overflow-hidden">
                    {emp.avatarUrl ? (
                      <Image src={emp.avatarUrl.startsWith('http') ? emp.avatarUrl : `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}${emp.avatarUrl}`} alt={emp.name} fill className="object-cover" sizes="40px" />
                    ) : (
                      <User size={18} className="text-[var(--fp-text-muted)]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className={`text-[15px] font-bold truncate ${isSelected ? 'text-[var(--fp-accent)]' : 'text-[var(--fp-text-primary)]'}`}>
                      {emp.name}
                    </h3>
                    <p className="text-xs text-[var(--fp-text-muted)] truncate">{emp.department || 'Không phòng ban'}</p>
                  </div>
                  <ChevronRight size={16} className={isSelected ? 'text-[var(--fp-accent)]' : 'text-[var(--fp-text-muted)]'} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Content - Gallery */}
        <div className={`flex-1 flex-col h-full overflow-hidden bg-[var(--fp-bg-base)] ${selectedUser ? 'flex' : 'hidden md:flex'}`}>
          {!selectedUser ? (
            <div className="fp-archive-empty flex-1 flex flex-col items-center justify-center p-6">
              <div className="fp-archive-orbit" aria-hidden="true"><div /><Camera size={44} strokeWidth={1.2} /><span>FIELD ARCHIVE</span></div>
              <h2 className="text-xl font-semibold mt-5 tracking-tight">Mỗi ca làm, một dấu ấn.</h2>
              <p className="text-sm text-[var(--fp-text-secondary)] mt-3 max-w-sm text-center leading-relaxed">Chọn một thành viên để xem ảnh check-in và thông tin thực địa trong ngày.</p>
            </div>
          ) : (
            <>
              {/* Gallery Header */}
              <div className="p-4 md:p-6 border-b border-[var(--fp-border)] shrink-0 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setSelectedUser(null)}
                    className="md:hidden w-8 h-8 flex items-center justify-center shrink-0 rounded-lg hover:bg-[var(--fp-bg-hover)] text-[var(--fp-text-secondary)] transition-colors -ml-2"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>
                  </button>
                  <div>
                    <h2 className="text-xl font-bold">{selectedUser.name}</h2>
                    <p className="text-sm text-[var(--fp-text-muted)] flex items-center gap-2 mt-1">
                      <Calendar size={14} /> Ngày hôm nay
                    </p>
                  </div>
                </div>
                <div className="px-3 py-1 rounded-full bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] text-sm font-medium">
                  {userPhotos.length} ảnh
                </div>
              </div>

              {/* Photos Grid */}
              <div className="flex-1 overflow-y-auto p-4 md:p-6">
                {loadingPhotos ? (
                  <div className="flex justify-center items-center h-32">
                    <Loader2 className="w-6 h-6 animate-spin text-[var(--fp-text-muted)]" />
                  </div>
                ) : userPhotos.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-64">
                    <EmptyState
                      illustration="/illustrations/HologramMonitor-Metal-V-L-Stone300.svg"
                      illustrationHeight={140}
                      icon={<ImageIcon size={22} />}
                      title="Chưa có ảnh chụp hôm nay"
                      description="Nhân viên này chưa thực hiện lượt check-in kèm ảnh nào trong ngày hôm nay."
                    />
                  </div>
                ) : (
                  <div data-fp-motion="cards" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                    {userPhotos.map((photo) => (
                    <div 
                      key={photo.id}
                      onClick={() => openImage(photo)}
                      role="button"
                      tabIndex={0}
                      aria-label={`Mở ảnh check-in lúc ${new Date(photo.deviceTime).toLocaleTimeString('vi-VN')}`}
                      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); void openImage(photo); } }}
                      className="fp-proof-card group cursor-pointer rounded-xl bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] overflow-hidden transition-all hover:ring-2 hover:ring-[var(--fp-accent)] hover:shadow-[var(--fp-shadow-md)]"
                    >
                      {/* Fake preview thumbnail (using icon for now until signed URL is loaded) */}
                      <div className="aspect-[3/4] bg-[var(--fp-bg-base)] flex items-center justify-center relative overflow-hidden">
                        <Camera size={32} className="text-[var(--fp-border-strong)] opacity-50 group-hover:scale-110 transition-transform" />
                        
                        <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/80 to-transparent">
                          <p className="text-xs font-bold text-white flex items-center gap-1.5 drop-shadow-md">
                            <Clock size={12} />
                            {new Date(photo.deviceTime).toLocaleTimeString('vi-VN')}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
        </div>
      </div>

      {/* Lucian Field Attendance 3-Factor Proof Modal (187) */}
      <LucianFieldProofModal
        isOpen={!!selectedProofData}
        onClose={() => setSelectedProofData(null)}
        data={selectedProofData}
      />
    </div>
  );
}
