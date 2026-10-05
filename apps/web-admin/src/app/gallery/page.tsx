'use client';

import { useState, useEffect } from 'react';
import { Camera, Image as ImageIcon, User, MapPin, Calendar, Clock, ChevronRight, X, Loader2 } from 'lucide-react';
import { authFetch } from '@/lib/auth';
import Image from 'next/image';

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
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<Employee | null>(null);
  const [userPhotos, setUserPhotos] = useState<Checkin[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [selectedImage, setSelectedImage] = useState<{ url: string; time: string; index: number } | null>(null);

  // Load employee list
  useEffect(() => {
    async function loadUsers() {
      try {
        const res = await authFetch(`${API_URL}/api/v1/admin/employees`);
        if (!res.ok) throw new Error('API Error');
        const data = await res.json();
        setEmployees(data.employees || []);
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

  const handleNextImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (selectedImage && selectedImage.index < userPhotos.length - 1) {
      const nextIdx = selectedImage.index + 1;
      const nextPhoto = userPhotos[nextIdx];
      
      if (nextPhoto.imageUrl?.startsWith('/uploads/')) {
        const match = nextPhoto.imageUrl.match(/\/uploads\/([^/]+)\/(.*)/);
        if (match) {
          setSelectedImage({ url: `${API_URL}/api/v1/files/local/${match[1]}/${match[2]}`, time: nextPhoto.deviceTime, index: nextIdx });
          return;
        }
      }

      authFetch(`${API_URL}/api/v1/files/checkins/${nextPhoto.id}/url`).then(async (res) => {
        if (!res.ok) throw new Error('API Error');
        return res.json();
      }).then((data) => {
        setSelectedImage({ url: data.url.startsWith('/') ? `${API_URL}${data.url}` : data.url, time: nextPhoto.deviceTime, index: nextIdx });
      }).catch(err => console.error(err));
    }
  };

  const handlePrevImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (selectedImage && selectedImage.index > 0) {
      const prevIdx = selectedImage.index - 1;
      const prevPhoto = userPhotos[prevIdx];
      
      if (prevPhoto.imageUrl?.startsWith('/uploads/')) {
        const match = prevPhoto.imageUrl.match(/\/uploads\/([^/]+)\/(.*)/);
        if (match) {
          setSelectedImage({ url: `${API_URL}/api/v1/files/local/${match[1]}/${match[2]}`, time: prevPhoto.deviceTime, index: prevIdx });
          return;
        }
      }

      authFetch(`${API_URL}/api/v1/files/checkins/${prevPhoto.id}/url`).then(async (res) => {
        if (!res.ok) throw new Error('API Error');
        return res.json();
      }).then((data) => {
        setSelectedImage({ url: data.url.startsWith('/') ? `${API_URL}${data.url}` : data.url, time: prevPhoto.deviceTime, index: prevIdx });
      }).catch(err => console.error(err));
    }
  };

  const openImage = async (checkin: Checkin, index: number) => {
    try {
      if (checkin.imageUrl?.startsWith('/uploads/')) {
        const match = checkin.imageUrl.match(/\/uploads\/([^/]+)\/(.*)/);
        if (match) {
          setSelectedImage({ url: `${API_URL}/api/v1/files/local/${match[1]}/${match[2]}`, time: checkin.deviceTime, index });
          return;
        }
      }

      const res = await authFetch(`${API_URL}/api/v1/files/checkins/${checkin.id}/url`);
      if (!res.ok) throw new Error('API Error');
      const data = await res.json();
      setSelectedImage({ url: data.url.startsWith('/') ? `${API_URL}${data.url}` : data.url, time: checkin.deviceTime, index });
    } catch (e) {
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
    <div className="flex flex-col md:flex-row h-[calc(100vh-64px)] w-full overflow-hidden bg-[var(--fp-bg-base)]">
      
      {/* Sidebar - User List */}
      <div className={`w-full md:w-[320px] shrink-0 border-r border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex-col h-full overflow-hidden ${selectedUser ? 'hidden md:flex' : 'flex'}`}>
        <div className="p-4 border-b border-[var(--fp-border)] shrink-0">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <ImageIcon className="text-[var(--fp-accent)]" size={20} />
            Thư viện ảnh hôm nay
          </h2>
          <p className="text-sm text-[var(--fp-text-muted)] mt-1">Chọn nhân viên để xem ảnh</p>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {employees.map(emp => {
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
          <div className="flex-1 flex flex-col items-center justify-center text-[var(--fp-text-muted)]">
            <Camera size={48} className="opacity-20 mb-4" />
            <p className="text-base font-medium">Chọn một nhân viên ở danh sách bên trái</p>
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
                <div className="flex flex-col items-center justify-center h-48 text-[var(--fp-text-muted)]">
                  <ImageIcon size={32} className="opacity-30 mb-3" />
                  <p>Nhân viên này chưa chụp ảnh nào trong hôm nay</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                  {userPhotos.map((photo, idx) => (
                    <div 
                      key={photo.id}
                      onClick={() => openImage(photo, idx)}
                      className="group cursor-pointer rounded-xl bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] overflow-hidden transition-all hover:ring-2 hover:ring-[var(--fp-accent)] hover:shadow-[var(--fp-shadow-md)]"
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

      {/* Image Viewer Modal */}
      {selectedImage && (
        <div 
          className="fixed inset-0 z-[9999] bg-black/90 backdrop-blur-sm flex items-center justify-center"
          onClick={() => setSelectedImage(null)}
        >
          {/* Close button */}
          <button 
            className="absolute top-4 right-4 md:top-6 md:right-6 w-10 h-10 bg-white/10 hover:bg-white/20 text-white rounded-full flex items-center justify-center transition-colors"
            onClick={() => setSelectedImage(null)}
          >
            <X size={20} />
          </button>

          <div className="absolute top-4 left-4 md:top-6 md:left-6 text-white text-shadow-md">
            <p className="font-bold text-lg">{selectedUser?.name}</p>
            <p className="text-white/70 flex items-center gap-1.5 text-sm mt-1">
              <Clock size={14} /> {new Date(selectedImage.time).toLocaleString('vi-VN')}
            </p>
          </div>

            <div 
              className="relative w-[90vw] h-[85vh] rounded-lg overflow-hidden flex items-center justify-center"
              onClick={e => e.stopPropagation()}
            >
              <Image 
                src={selectedImage.url} 
                alt="Check-in" 
                fill
                className="object-contain rounded-lg"
                sizes="90vw"
              />
            </div>

          {/* Controls */}
          {userPhotos.length > 1 && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-4 bg-black/50 backdrop-blur-md px-4 py-2 rounded-full border border-white/10" onClick={e => e.stopPropagation()}>
              <button 
                onClick={handlePrevImage}
                disabled={selectedImage.index === 0}
                className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition-colors text-white"
              >
                <ChevronRight size={20} className="rotate-180" />
              </button>
              <span className="text-white font-medium min-w-[3ch] text-center">
                {selectedImage.index + 1} / {userPhotos.length}
              </span>
              <button 
                onClick={handleNextImage}
                disabled={selectedImage.index === userPhotos.length - 1}
                className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition-colors text-white"
              >
                <ChevronRight size={20} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
