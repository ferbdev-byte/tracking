import ScreenReveal from '../components/ui/ScreenReveal';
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
  Wallet,
  ChevronDown,
  ChevronUp,
} from 'lucide-react-native';
import {
  getMySalarySlipDetail,
  SalarySlipDetail,
  SalaryItem,
  formatVND,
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
  const [showImagePreview, setShowImagePreview] = useState(false);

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

  const isPdf =
    slip?.salaryFileType === 'pdf' ||
    (slip?.salaryFileUrl && slip.salaryFileUrl.toLowerCase().includes('.pdf'));

  // Nhóm các khoản mục lương theo group
  const incomeItems = (slip?.items || []).filter((it) => it.group === 'INCOME');
  const otherItems = (slip?.items || []).filter((it) => it.group === 'OTHER');
  const deductionItems = (slip?.items || []).filter((it) => it.group === 'DEDUCTION');
  const hasItems = Boolean(slip?.items && slip.items.length > 0);

  const totalIncome =
    slip?.totalIncome != null
      ? slip.totalIncome
      : incomeItems.reduce((acc, it) => acc + (it.amount || 0), 0);
  const totalOther =
    slip?.totalOther != null
      ? slip.totalOther
      : otherItems.reduce((acc, it) => acc + (it.amount || 0), 0);
  const totalDeduction =
    slip?.totalDeduction != null
      ? slip.totalDeduction
      : deductionItems.reduce((acc, it) => acc + (it.amount || 0), 0);
  const netSalary =
    slip?.netSalary != null
      ? slip.netSalary
      : totalIncome + totalOther - totalDeduction;

  const hasWorkDays =
    slip?.standardWorkDays != null || slip?.actualWorkDays != null;

  const renderItemRow = (item: SalaryItem, isDeduction = false) => (
    <View key={item.id} style={styles.itemRow}>
      <View style={styles.itemLeft}>
        <Text style={styles.itemName} numberOfLines={2}>
          {item.name}
        </Text>
        {item.note ? (
          <Text style={styles.itemNote} numberOfLines={2}>
            {item.note}
          </Text>
        ) : null}
      </View>
      <Text
        style={[
          styles.itemAmount,
          isDeduction ? styles.deductionAmount : styles.incomeAmount,
        ]}
      >
        {isDeduction ? `-${formatVND(item.amount)}` : formatVND(item.amount)}
      </Text>
    </View>
  );

  return (
    <ScreenReveal><SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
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
            <ExternalLink size={20} color="#52D6A0" />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#52D6A0" />
          <Text style={styles.loadingText}>Đang tải chi tiết phiếu lương...</Text>
        </View>
      ) : error || !slip ? (
        <View style={styles.centerContainer}>
          <AlertCircle size={44} color="#FF7C8A" />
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
              tintColor="#52D6A0"
              colors={['#52D6A0']}
            />
          }
        >
          {/* 1. HERO CARD: Thông tin kỳ, trạng thái & THỰC LĨNH NỔI BẬT */}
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
                <CheckCircle2 size={13} color="#52D6A0" style={{ marginRight: 4 }} />
                <Text style={styles.statusText}>Đã phát hành</Text>
              </View>
            </View>

            {/* Số Thực lĩnh nổi bật */}
            <View style={styles.netSalaryBox}>
              <Text style={styles.netSalaryLabel}>Thực lĩnh</Text>
              <Text style={styles.netSalaryAmount} numberOfLines={1} adjustsFontSizeToFit>
                {formatVND(netSalary)}
              </Text>
            </View>

            <View style={styles.heroDivider} />

            <View style={styles.userRow}>
              <View style={styles.avatarMini}>
                <User size={16} color="#52D6A0" />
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

          {/* 2. THẺ CHI TIẾT CÁC KHOẢN LƯƠNG */}
          <View style={styles.detailsCard}>
            <View style={styles.detailsCardHeader}>
              <View style={styles.detailsHeaderIcon}>
                <Wallet size={18} color="#52D6A0" />
              </View>
              <Text style={styles.detailsCardTitle}>Chi tiết các khoản lương</Text>
            </View>

            {/* Dòng tóm tắt ngày công (ẩn nếu null) */}
            {hasWorkDays && (
              <View style={styles.workDaysBox}>
                <View style={styles.workDaysCol}>
                  <Text style={styles.workDaysLabel}>Công chuẩn</Text>
                  <Text style={styles.workDaysVal}>
                    {slip.standardWorkDays != null ? `${slip.standardWorkDays} công` : '-'}
                  </Text>
                </View>
                <View style={styles.workDaysDivider} />
                <View style={styles.workDaysCol}>
                  <Text style={styles.workDaysLabel}>Công thực tế</Text>
                  <Text style={[styles.workDaysVal, { color: '#52D6A0' }]}>
                    {slip.actualWorkDays != null ? `${slip.actualWorkDays} công` : '-'}
                  </Text>
                </View>
              </View>
            )}

            {!hasItems ? (
              /* Trạng thái chưa có khoản mục chi tiết */
              <View style={styles.emptyItemsBox}>
                <Info size={22} color="#ABB4CB" style={{ marginBottom: 6 }} />
                <Text style={styles.emptyItemsText}>
                  Phiếu lương chi tiết đang được kế toán cập nhật
                </Text>
              </View>
            ) : (
              <View style={styles.itemsListContainer}>
                {/* Nhóm Thu nhập (INCOME) */}
                {incomeItems.length > 0 && (
                  <View style={styles.groupSection}>
                    <Text style={styles.groupSectionTitle}>Các khoản thu nhập</Text>
                    {incomeItems.map((item) => renderItemRow(item, false))}
                  </View>
                )}

                {/* Nhóm Các khoản khác (OTHER) */}
                {otherItems.length > 0 && (
                  <View style={styles.groupSection}>
                    <Text style={styles.groupSectionTitle}>Các khoản khác</Text>
                    {otherItems.map((item) => renderItemRow(item, false))}
                  </View>
                )}

                {/* Nhóm Khấu trừ (DEDUCTION) */}
                {deductionItems.length > 0 && (
                  <View style={styles.groupSection}>
                    <Text style={styles.groupSectionTitle}>Các khoản khấu trừ</Text>
                    {deductionItems.map((item) => renderItemRow(item, true))}
                  </View>
                )}

                {/* Tổng kết cuối thẻ */}
                <View style={styles.summaryBreakdown}>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryRowLabel}>Tổng thu nhập</Text>
                    <Text style={styles.summaryRowIncomeVal}>{formatVND(totalIncome)}</Text>
                  </View>

                  {totalOther > 0 && (
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryRowLabel}>Tổng khoản khác</Text>
                      <Text style={styles.summaryRowOtherVal}>{formatVND(totalOther)}</Text>
                    </View>
                  )}

                  {totalDeduction > 0 && (
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryRowLabel}>Tổng khấu trừ</Text>
                      <Text style={styles.summaryRowDeductionVal}>
                        -{formatVND(totalDeduction)}
                      </Text>
                    </View>
                  )}

                  <View style={styles.netSummaryRow}>
                    <Text style={styles.netSummaryLabel}>Thực lĩnh</Text>
                    <Text style={styles.netSummaryAmount}>{formatVND(netSalary)}</Text>
                  </View>
                </View>
              </View>
            )}
          </View>

          {/* 3. THẺ PHIẾU LƯƠNG BẢN GỐC (Thu gọn, ẩn hoàn toàn nếu không có file) */}
          {slip.salaryFileUrl ? (
            <View style={styles.fileCard}>
              <View style={styles.fileCardHeader}>
                <View style={styles.fileCardHeaderLeft}>
                  <View
                    style={[
                      styles.fileIconMini,
                      isPdf ? styles.fileIconMiniPdf : styles.fileIconMiniImg,
                    ]}
                  >
                    {isPdf ? (
                      <FileText size={18} color="#F43F5E" />
                    ) : (
                      <FileImage size={18} color="#FF986A" />
                    )}
                  </View>
                  <View style={styles.fileHeaderTitles}>
                    <Text style={styles.fileCardTitle}>Phiếu lương bản gốc</Text>
                    <Text style={styles.fileCardSub}>
                      {isPdf
                        ? 'Tài liệu PDF chính thức từ kế toán'
                        : 'Bản chụp phiếu lương đã ký duyệt'}
                    </Text>
                  </View>
                </View>
                <View
                  style={[
                    styles.fileFormatTag,
                    isPdf ? styles.fileFormatTagPdf : styles.fileFormatTagImg,
                  ]}
                >
                  <Text
                    style={[
                      styles.fileFormatTagText,
                      isPdf ? styles.fileFormatTagTextPdf : styles.fileFormatTagTextImg,
                    ]}
                  >
                    {isPdf ? 'PDF' : 'ẢNH'}
                  </Text>
                </View>
              </View>

              {isPdf ? (
                /* Thao tác mở file PDF */
                <View style={styles.pdfActionBox}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={handleOpenExternal}
                    style={styles.openPdfBtn}
                  >
                    <ExternalLink size={16} color="#ffffff" style={{ marginRight: 8 }} />
                    <Text style={styles.openPdfBtnText}>Xem file PDF</Text>
                  </TouchableOpacity>
                  <Text style={styles.fileHintText}>
                    Tài liệu sẽ được mở trong ứng dụng xem PDF hoặc trình duyệt trên máy
                  </Text>
                </View>
              ) : (
                /* Thao tác xem ảnh phiếu lương */
                <View style={styles.imageActionBox}>
                  <View style={styles.imageBtnGroup}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => {
                        hapticFeedback.touch();
                        setShowImagePreview((prev) => !prev);
                      }}
                      style={styles.toggleImageBtn}
                    >
                      {showImagePreview ? (
                        <>
                          <ChevronUp size={16} color="#FF986A" style={{ marginRight: 6 }} />
                          <Text style={styles.toggleImageBtnText}>Thu gọn ảnh</Text>
                        </>
                      ) : (
                        <>
                          <ChevronDown size={16} color="#FF986A" style={{ marginRight: 6 }} />
                          <Text style={styles.toggleImageBtnText}>Xem file ảnh</Text>
                        </>
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={handleOpenExternal}
                      style={styles.openExternalBtn}
                    >
                      <ExternalLink size={14} color="rgba(255, 255, 255, 0.7)" style={{ marginRight: 4 }} />
                      <Text style={styles.openExternalBtnText}>Mở ảnh gốc</Text>
                    </TouchableOpacity>
                  </View>

                  {showImagePreview && (
                    <View style={styles.imageViewerContainer}>
                      <View style={styles.zoomHintBar}>
                        <ZoomIn size={13} color="rgba(255, 255, 255, 0.5)" style={{ marginRight: 6 }} />
                        <Text style={styles.zoomHintText}>
                          Dùng 2 ngón tay để thu phóng ảnh hoặc cuộn để xem
                        </Text>
                      </View>

                      <View style={styles.imageWrapper}>
                        {imageLoading && (
                          <View style={styles.imageLoadingOverlay}>
                            <ActivityIndicator size="small" color="#52D6A0" />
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
                </View>
              )}
            </View>
          ) : null}

          {/* 4. GHI CHÚ BẢO MẬT */}
          <View style={styles.securityCard}>
            <View style={styles.securityHeader}>
              <ShieldCheck size={16} color="#52D6A0" />
              <Text style={styles.securityTitle}>Thông tin bảo mật</Text>
            </View>
            <Text style={styles.securityText}>
              Phiếu lương là tài liệu bảo mật riêng cho từng nhân viên. Vui lòng không chia sẻ thông tin thu nhập cho người khác để đảm bảo tính an toàn dữ liệu.
            </Text>
          </View>
        </ScrollView>
      )}
    </SafeAreaView></ScreenReveal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0E1119',
  },
  header: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(9, 10, 15, 0.95)',
  },
  backBtn: {
    width: 48,
    height: 48,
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
    fontSize: 22,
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
    color: '#FF7C8A',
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
    color: '#FF7C8A',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },

  /* Hero Card */
  heroCard: {
    backgroundColor: '#121622',
    borderRadius: 26,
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
    fontSize: 16,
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
    color: '#52D6A0',
  },

  /* Thực lĩnh nổi bật */
  netSalaryBox: {
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.2)',
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  netSalaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.65)',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  netSalaryAmount: {
    fontSize: 28,
    fontWeight: '700',
    color: '#52D6A0',
    letterSpacing: 0.5,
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
    minWidth: 0,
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

  /* Chi tiết các khoản lương */
  detailsCard: {
    backgroundColor: '#121622',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 16,
    marginBottom: 16,
  },
  detailsCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  detailsHeaderIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailsCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#ffffff',
  },

  /* Tóm tắt ngày công */
  workDaysBox: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 14,
    alignItems: 'center',
  },
  workDaysCol: {
    flex: 1,
    alignItems: 'center',
  },
  workDaysDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  workDaysLabel: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.5)',
    marginBottom: 2,
  },
  workDaysVal: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },

  /* Empty state khi chưa có items */
  emptyItemsBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyItemsText: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.5)',
    textAlign: 'center',
  },

  /* Danh sách khoản mục */
  itemsListContainer: {
    gap: 14,
  },
  groupSection: {
    gap: 8,
  },
  groupSectionTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.45)',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.04)',
    gap: 10,
  },
  itemLeft: {
    flex: 1,
    minWidth: 0,
  },
  itemName: {
    fontSize: 13.5,
    color: '#ffffff',
    fontWeight: '500',
  },
  itemNote: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.4)',
    marginTop: 2,
  },
  itemAmount: {
    fontSize: 13.5,
    fontWeight: '700',
    flexShrink: 0,
    textAlign: 'right',
  },
  incomeAmount: {
    color: '#52D6A0',
  },
  deductionAmount: {
    color: '#FF7C8A',
  },

  /* Tổng kết cuối thẻ chi tiết */
  summaryBreakdown: {
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    gap: 6,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 2,
  },
  summaryRowLabel: {
    fontSize: 12.5,
    color: 'rgba(255, 255, 255, 0.65)',
  },
  summaryRowIncomeVal: {
    fontSize: 13,
    fontWeight: '600',
    color: '#52D6A0',
  },
  summaryRowOtherVal: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
  },
  summaryRowDeductionVal: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FF7C8A',
  },
  netSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  netSummaryLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },
  netSummaryAmount: {
    fontSize: 18,
    fontWeight: '700',
    color: '#52D6A0',
  },

  /* Thẻ File bản gốc (thu gọn) */
  fileCard: {
    backgroundColor: '#121622',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 16,
    marginBottom: 16,
  },
  fileCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fileCardHeaderLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  fileIconMini: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileIconMiniPdf: {
    backgroundColor: 'rgba(244, 63, 94, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.25)',
  },
  fileIconMiniImg: {
    backgroundColor: 'rgba(255, 130, 72, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 130, 72, 0.25)',
  },
  fileHeaderTitles: {
    flex: 1,
    minWidth: 0,
  },
  fileCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
  fileCardSub: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.45)',
    marginTop: 1,
  },
  fileFormatTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    flexShrink: 0,
  },
  fileFormatTagPdf: {
    backgroundColor: 'rgba(244, 63, 94, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.3)',
  },
  fileFormatTagImg: {
    backgroundColor: 'rgba(255, 130, 72, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255, 130, 72, 0.3)',
  },
  fileFormatTagText: {
    fontSize: 10,
    fontWeight: '800',
  },
  fileFormatTagTextPdf: {
    color: '#F43F5E',
  },
  fileFormatTagTextImg: {
    color: '#FF986A',
  },

  pdfActionBox: {
    marginTop: 14,
    alignItems: 'center',
  },
  openPdfBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E11D48',
    paddingVertical: 12,
    borderRadius: 12,
  },
  openPdfBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#ffffff',
  },
  fileHintText: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.35)',
    marginTop: 8,
    textAlign: 'center',
  },

  imageActionBox: {
    marginTop: 12,
  },
  imageBtnGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  toggleImageBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 130, 72, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 130, 72, 0.25)',
    paddingVertical: 10,
    borderRadius: 12,
  },
  toggleImageBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FF986A',
  },
  openExternalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  openExternalBtnText: {
    fontSize: 12,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.8)',
  },

  imageViewerContainer: {
    marginTop: 12,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  zoomHintBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  zoomHintText: {
    fontSize: 10.5,
    color: 'rgba(255, 255, 255, 0.5)',
  },
  imageWrapper: {
    height: 420,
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
    minHeight: 420,
  },
  salaryImage: {
    width: SCREEN_WIDTH - 64,
    height: 400,
  },

  /* Thông tin bảo mật */
  securityCard: {
    backgroundColor: 'rgba(16, 185, 129, 0.05)',
    borderRadius: 26,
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
    color: '#52D6A0',
  },
  securityText: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.5)',
    lineHeight: 16,
  },
});
