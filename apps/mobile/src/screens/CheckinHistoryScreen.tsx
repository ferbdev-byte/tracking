import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Calendar, MapPin, Cloud } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAllCheckins } from '../services/CheckinQueue';
import { theme } from '../theme';
import FieldHeader from '../components/FieldHeader';
import FieldEmptyState from '../components/FieldEmptyState';
import FieldStatusBadge from '../components/FieldStatusBadge';

export default function CheckinHistoryScreen({ navigation }: any) {
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      const userData = await AsyncStorage.getItem('user');
      if (userData) {
        const user = JSON.parse(userData);
        const data = await getAllCheckins(user.id);
        setHistory(data);
      }
    } catch (e) {
      console.log('Error loading history:', e);
    } finally {
      setLoading(false);
    }
  };

  const groupCheckinsByDate = (checkins: any[]) => {
    const groups: { [key: string]: any[] } = {};
    checkins.forEach(chk => {
      const dateStr = new Date(chk.deviceTime).toLocaleDateString('vi-VN');
      if (!groups[dateStr]) groups[dateStr] = [];
      groups[dateStr].push(chk);
    });
    return groups;
  };

  const groupedHistory = groupCheckinsByDate(history);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <FieldHeader
        title="Lịch sử Check-in"
        onBack={() => navigation.goBack()}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {loading ? (
          <ActivityIndicator color={theme.colors.primary} size="large" style={{ marginTop: 40 }} />
        ) : history.length === 0 ? (
          <FieldEmptyState
            title="Chưa có dữ liệu lịch sử"
            description="Các lượt check-in chụp ảnh tại điểm hẹn sẽ hiển thị đầy đủ theo dòng thời gian tại đây."
          />
        ) : (
          Object.keys(groupedHistory).map((date) => (
            <View key={date} style={styles.dateGroup}>
              <View style={styles.dateHeader}>
                <View style={styles.dateIconPill}>
                  <Calendar size={15} color={theme.colors.primary} />
                </View>
                <Text style={styles.dateText}>{date}</Text>
              </View>
              
              <View style={styles.timeline}>
                {groupedHistory[date].map((item: any, index: number) => {
                  const timeStr = new Date(item.deviceTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                  const syncVariant = item.synced === 1 ? 'success' : (item.synced === -1 ? 'danger' : 'warning');
                  const syncLabel = item.synced === 1 ? 'Đã đồng bộ' : (item.synced === -1 ? 'Lỗi đồng bộ' : 'Chờ đồng bộ');

                  return (
                    <View key={item.id} style={styles.timelineItem}>
                      <View style={styles.timelineGutter}>
                        <View style={styles.timelineDot} />
                        {index !== groupedHistory[date].length - 1 && <View style={styles.timelineLine} />}
                      </View>
                      <View style={styles.timelineCard}>
                        <View style={styles.timelineHeaderRow}>
                          <Text style={styles.timelineActivity}>CHECK-IN HIỆN TRƯỜNG</Text>
                          <Text style={styles.timelineTime}>{timeStr}</Text>
                        </View>
                        
                        <View style={styles.coordRow}>
                          <MapPin size={13} color={theme.colors.textSecondary} />
                          <Text style={styles.timelineLocation}>{item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}</Text>
                        </View>

                        {item.imageUri && !failedImages[item.id] ? (
                          <View style={styles.watermarkWrapper}>
                            <Image 
                              source={{ uri: item.imageUri }} 
                              style={styles.timelineImage} 
                              resizeMode="cover"
                              onError={() => setFailedImages(prev => ({ ...prev, [item.id]: true }))}
                            />
                            <View style={styles.watermarkOverlay}>
                              <Text style={styles.watermarkText}>{timeStr}</Text>
                              <Text style={styles.watermarkText}>{item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}</Text>
                            </View>
                          </View>
                        ) : item.synced === 1 ? (
                          <View style={styles.cloudStoredBadge}>
                            <Cloud size={14} color={theme.colors.textSecondary} />
                            <Text style={styles.cloudStoredText}>Ảnh đã được lưu trên máy chủ</Text>
                          </View>
                        ) : null}
                        <View style={styles.timelineStatusRow}>
                          <FieldStatusBadge
                            variant={syncVariant}
                            label={syncLabel}
                          />
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  scrollContent: { padding: 16, paddingBottom: 110 },

  dateGroup: { marginBottom: 24 },
  dateHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14, marginLeft: 4 },
  dateIconPill: { width: 28, height: 28, borderRadius: 14, backgroundColor: theme.colors.primaryGlow, justifyContent: 'center', alignItems: 'center' },
  dateText: { fontSize: 15, fontWeight: '700', color: theme.colors.textPrimary },

  timeline: { flex: 1 },
  timelineItem: { flexDirection: 'row', marginBottom: 14 },
  timelineGutter: { width: 24, alignItems: 'center' },
  timelineDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: theme.colors.primary, marginTop: 12, borderWidth: 2, borderColor: theme.colors.background },
  timelineLine: { width: 2, flex: 1, backgroundColor: theme.colors.borderStrong, marginTop: 4, marginBottom: -10 },
  
  timelineCard: {
    flex: 1,
    marginLeft: 10,
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
    ...theme.shadows.card
  },
  timelineHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  timelineActivity: { fontSize: 13, fontWeight: '800', color: theme.colors.textPrimary, letterSpacing: 0.5 },
  timelineTime: { ...theme.typography.mono, color: theme.colors.textSecondary, fontSize: 13, fontWeight: '600' },
  coordRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 10 },
  timelineLocation: { fontSize: 12, color: theme.colors.textSecondary, fontFamily: 'monospace' },
  
  timelineImage: { width: '100%', height: 180, borderRadius: 12, backgroundColor: theme.colors.background, borderWidth: 1, borderColor: theme.colors.border },
  watermarkWrapper: { position: 'relative', marginBottom: 10, borderRadius: 12, overflow: 'hidden' },
  watermarkOverlay: { 
    position: 'absolute', bottom: 8, right: 8, 
    backgroundColor: 'rgba(15, 23, 42, 0.75)', 
    paddingHorizontal: 8, paddingVertical: 4, 
    borderRadius: 6 
  },
  watermarkText: { ...theme.typography.mono, color: '#FFFFFF', fontSize: 10, textAlign: 'right' },
  
  cloudStoredBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.surfaceHighlight || '#F1F5F9',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  cloudStoredText: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    fontWeight: '500',
  },

  timelineStatusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start' },
});
