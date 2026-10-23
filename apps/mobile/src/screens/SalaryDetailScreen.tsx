import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Image,
  Linking,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  CheckCircle2,
  Info,
  User,
  ShieldCheck,
  FileText,
  FileImage,
  ExternalLink,
  ZoomIn,
  AlertCircle,
  Clock,
} from 'lucide-react-native';
import {
  getMySalarySlipDetail,
  SalarySlipDetail,
} from '../api/payroll';
import { hapticFeedback } from '../utils/haptics';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function SalaryDetailScreen({ route, navigation }: any) {
  const { slipId } = route.params || {};

  const [slip, setSlip] = useState<SalarySlipDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(false);

  const fetchDetail = useCallback(async () => {
    if (!slipId) {
      setError('Thiếu mã phiếu lương');
      setLoading(false);
      return;
    }

    try {
      setError(null);
      const data = await getMySalarySlipDetail(slipId);
      if (!data) {
        setError('Phiếu lương không tồn tại hoặc chưa được phát hành');
      } else {
        setSlip(data);
      }
    } catch (err: any) {
      if (__DEV__) console.warn('[SalaryDetail] Error fetching slip detail:', err);
      setError(err?.response?.data?.error || 'Không thể tải chi tiết phiếu lương. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [slipId]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const handleRefresh = () => {
    hapticFeedback.touch();
    setRefreshing(true);
    fetchDetail();
  };

  const handleOpenExternal = async () => {
    if (!slip?.salaryFileUrl) return;
    hapticFeedback.action();
    try {
      await Linking.openURL(slip.salaryFileUrl);
    } catch (err) {
      if (__DEV__) console.warn('Could not open file URL:', err);
    }
  };

  const isPdf = slip?.salaryFileType === 'pdf' || (slip?.salaryFileUrl && slip.salaryFileUrl.toLowerCase().includes('.pdf'));

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Header Bar */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => {
            hapticFeedback.touch();
            navigation.goBack();
          }}
          style={styles.backBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ArrowLeft size={22} color="#ffffff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Chi tiết phiếu lương</Text>
        {slip?.salaryFileUrl ? (
          <TouchableOpacity
            onPress={handleOpenExternal}
            style={styles.headerActionBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <ExternalLink size={20} color="#10B981" />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#10B981" />
          <Text style={styles.loadingText}>Đang tải chi tiết phiếu lương...</Text>
        </View>
      ) : error || !slip ? (
        <View style={styles.centerContainer}>
          <AlertCircle size={44} color="#EF4444" />
          <Text style={styles.errorTitle}>{error || 'Không tìm thấy phiếu lương'}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => {
              setLoading(true);
              fetchDetail();
            }}
          >
            <Text style={styles.retryText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor="#10B981"
              colors={['#10B981']}
            />
          }
        >
          {/* Hero Card: Thông tin kỳ & trạng thái */}
          <View style={styles.heroCard}>
            <View style={styles.heroHeader}>
              <View style={styles.heroTitleContainer}>
                <Text style={styles.heroPeriod} numberOfLines={1} ellipsizeMode="tail">
                  Phiếu lương tháng {slip.month}/{slip.year}
                </Text>
                <Text style={styles.heroSub} numberOfLines={1} ellipsizeMode="tail">
                  {(slip.periodName || '').replace(/bảng lương|bang luong/gi, 'Bảng công')}
                </Text>
              </View>

              <View style={styles.statusBadge}>
                <CheckCircle2 size={13} color="#10B981" style={{ marginRight: 4 }} />
                <Text style={styles.statusText}>Đã phát hành</Text>
              </View>
            </View>

            <View style={styles.heroDivider} />

            <View style={styles.userRow}>
              <View style={styles.avatarMini}>
                <User size={16} color="#10B981" />
              </View>
              <View style={styles.userTextContainer}>
                <Text style={styles.userNameText}>
                  {slip.user?.fullName || 'Nhân viên'}
                </Text>
                <Text style={styles.userCodeText}>
                  {slip.user?.employeeCode ? `Mã NV: ${slip.user.employeeCode}` : ''}
                  {slip.user?.department ? ` • ${slip.user.department}` : ''}
                </Text>
              </View>
            </View>

            {slip.salaryPublishedAt && (
              <View style={styles.publishDateRow}>
                <Clock size={12} color="rgba(255, 255, 255, 0.4)" style={{ marginRight: 5 }} />
                <Text style={styles.publishDateText}>
                  Phát hành: {new Date(slip.salaryPublishedAt).toLocaleDateString('vi-VN')}
                </Text>
              </View>
            )}
          </View>

          {/* Nội dung File Đính kèm */}
          {!slip.salaryFileUrl ? (
            <View style={styles.emptyCard}>
              <Info size={36} color="#F59E0B" />
              <Text style={styles.emptyCardTitle}>Chưa có file đính kèm</Text>
              <Text style={styles.emptyCardDesc}>
                Phiếu lương của bạn chưa được đính kèm file ảnh hoặc PDF. Vui lòng liên hệ phòng kế toán để được hỗ trợ.
              </Text>
            </View>
          ) : isPdf ? (
            /* Trường hợp file PDF: Thẻ mở PDF với Linking */
            <View style={styles.pdfCard}>
              <View style={styles.pdfIconCircle}>
                <FileText size={42} color="#F43F5E" />
              </View>
              <Text style={styles.pdfTitle}>Tài liệu phiếu lương PDF</Text>
              <Text style={styles.pdfDesc}>
                Phiếu lương đã được kế toán đóng dấu và lưu trữ dưới định dạng tài liệu bảo mật PDF.
              </Text>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleOpenExternal}
                style={styles.openPdfBtn}
              >
                <ExternalLink size={18} color="#ffffff" style={{ marginRight: 8 }} />
                <Text style={styles.openPdfBtnText}>Mở tài liệu PDF</Text>
              </TouchableOpacity>
              <Text style={styles.pdfHint}>
                Tài liệu sẽ được mở trong ứng dụng xem PDF hoặc trình duyệt trên thiết bị
              </Text>
            </View>
          ) : (
            /* Trường hợp file Ảnh: Hiển thị ảnh có hỗ trợ zoom với ScrollView */
            <View style={styles.imageCard}>
              <View style={styles.imageCardHeader}>
                <View style={styles.imageHeaderLeft}>
                  <FileImage size={18} color="#0A7EA4" />
                  <Text style={styles.imageCardTitle}>Ảnh phiếu lương</Text>
                </View>

                <TouchableOpacity
                  onPress={handleOpenExternal}
                  style={styles.openOriginBtn}
                >
                  <ExternalLink size={13} color="#38BDF8" style={{ marginRight: 4 }} />
                  <Text style={styles.openOriginBtnText}>Mở ảnh gốc</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.zoomHintBar}>
                <ZoomIn size={14} color="rgba(255, 255, 255, 0.5)" style={{ marginRight: 6 }} />
                <Text style={styles.zoomHintText}>
                  Dùng 2 ngón tay để thu phóng ảnh hoặc cuộn để xem chi tiết
                </Text>
              </View>

              {/* ScrollView hỗ trợ Zoom 100% JS thuần */}
              <View style={styles.imageWrapper}>
                {imageLoading && (
                  <View style={styles.imageLoadingOverlay}>
                    <ActivityIndicator size="small" color="#10B981" />
                  </View>
                )}
                <ScrollView
                  maximumZoomScale={5}
                  minimumZoomScale={1}
                  centerContent={true}
                  showsHorizontalScrollIndicator={false}
                  showsVerticalScrollIndicator={false}
                  style={styles.zoomScrollView}
                  contentContainerStyle={styles.zoomScrollContent}
                >
                  <Image
                    source={{ uri: slip.salaryFileUrl }}
                    style={styles.salaryImage}
                    resizeMode="contain"
                    onLoadStart={() => setImageLoading(true)}
                    onLoadEnd={() => setImageLoading(false)}
                  />
                </ScrollView>
              </View>
            </View>
          )}

          {/* Ghi chú bảo mật */}
          <View style={styles.securityCard}>
            <View style={styles.securityHeader}>
              <ShieldCheck size={16} color="#10B981" />
              <Text style={styles.securityTitle}>Thông tin bảo mật</Text>
            </View>
            <Text style={styles.securityText}>
              Phiếu lương là tài liệu bảo mật riêng cho từng nhân viên. Đường dẫn tải file được cấp quyền bảo mật và có hiệu lực trong 10 phút để chống rò rỉ dữ liệu.
            </Text>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#090A0F',
  },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(9, 10, 15, 0.95)',
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  headerActionBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.2)',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#ffffff',
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingText: {
    marginTop: 14,
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.6)',
  },
  errorTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#EF4444',
    textAlign: 'center',
    marginTop: 12,
    marginBottom: 16,
  },
  retryBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  retryText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#EF4444',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  heroCard: {
    backgroundColor: '#121622',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
    padding: 18,
    marginBottom: 16,
  },
  heroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  heroTitleContainer: {
    flex: 1,
    minWidth: 0,
    marginRight: 8,
  },
  heroPeriod: {
    fontSize: 17,
    fontWeight: '800',
    color: '#ffffff',
  },
  heroSub: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 2,
  },
  statusBadge: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#10B981',
  },
  heroDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginVertical: 12,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatarMini: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userTextContainer: {
    flex: 1,
  },
  userNameText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
  userCodeText: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 1,
    fontFamily: 'monospace',
  },
  publishDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.05)',
  },
  publishDateText: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.4)',
  },
  emptyCard: {
    backgroundColor: '#12141C',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 28,
    alignItems: 'center',
    textAlign: 'center',
    marginBottom: 16,
  },
  emptyCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#ffffff',
    marginTop: 12,
    marginBottom: 6,
  },
  emptyCardDesc: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.5)',
    textAlign: 'center',
    lineHeight: 18,
  },
  pdfCard: {
    backgroundColor: '#12141C',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.25)',
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
  },
  pdfIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: 'rgba(244, 63, 94, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  pdfTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 6,
  },
  pdfDesc: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.5)',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
    paddingHorizontal: 12,
  },
  openPdfBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E11D48',
    paddingVertical: 13,
    borderRadius: 14,
    shadowColor: '#E11D48',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 3,
  },
  openPdfBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
  pdfHint: {
    fontSize: 10.5,
    color: 'rgba(255, 255, 255, 0.35)',
    marginTop: 10,
    textAlign: 'center',
  },
  imageCard: {
    backgroundColor: '#12141C',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
    marginBottom: 16,
  },
  imageCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
  },
  imageHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  imageCardTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  openOriginBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.2)',
  },
  openOriginBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#38BDF8',
  },
  zoomHintBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.04)',
  },
  zoomHintText: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.5)',
  },
  imageWrapper: {
    height: 480,
    backgroundColor: '#07080B',
    position: 'relative',
  },
  imageLoadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(7, 8, 11, 0.7)',
    zIndex: 10,
  },
  zoomScrollView: {
    flex: 1,
  },
  zoomScrollContent: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 480,
  },
  salaryImage: {
    width: SCREEN_WIDTH - 36,
    height: 460,
  },
  securityCard: {
    backgroundColor: 'rgba(16, 185, 129, 0.05)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.15)',
    padding: 14,
  },
  securityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  securityTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#10B981',
  },
  securityText: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.5)',
    lineHeight: 16,
  },
});
