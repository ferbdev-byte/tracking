import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Calendar } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAllCheckins } from '../services/CheckinQueue';
import { theme } from '../theme';
import AnimatedButton from '../components/AnimatedButton';

export default function CheckinHistoryScreen({ navigation }: any) {
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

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
      <View style={styles.header}>
        <AnimatedButton onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ArrowLeft size={24} color={theme.colors.textPrimary} />
        </AnimatedButton>
        <Text style={styles.headerTitle}>Lịch sử Check-in</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {loading ? (
          <ActivityIndicator color={theme.colors.primary} style={{ marginTop: 40 }} />
        ) : history.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>Chưa có dữ liệu lịch sử.</Text>
          </View>
        ) : (
          Object.keys(groupedHistory).map((date) => (
            <View key={date} style={styles.dateGroup}>
              <View style={styles.dateHeader}>
                <Calendar size={16} color={theme.colors.textSecondary} />
                <Text style={styles.dateText}>{date}</Text>
              </View>
              
              <View style={styles.timeline}>
                {groupedHistory[date].map((item: any, index: number) => {
                  const timeStr = new Date(item.deviceTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                  return (
                    <View key={item.id} style={styles.timelineItem}>
                      <View style={styles.timelineGutter}>
                        <View style={styles.timelineDot} />
                        {index !== groupedHistory[date].length - 1 && <View style={styles.timelineLine} />}
                      </View>
                      <View style={styles.timelineContentBox}>
                        <View style={styles.timelineHeaderRow}>
                          <Text style={styles.timelineActivity}>CHECK-IN</Text>
                          <Text style={styles.timelineTime}>{timeStr}</Text>
                        </View>
                        <Text style={styles.timelineLocation}>{item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}</Text>
                        {item.imageUri && (
                          <View style={styles.watermarkWrapper}>
                            <Image source={{ uri: item.imageUri }} style={styles.timelineImage} />
                            <View style={styles.watermarkOverlay}>
                              <Text style={styles.watermarkText}>{timeStr}</Text>
                              <Text style={styles.watermarkText}>{item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}</Text>
                            </View>
                          </View>
                        )}
                        <View style={styles.timelineStatusRow}>
                          <View style={[styles.statusIndicator, item.synced === 1 ? styles.statusBgOk : (item.synced === -1 ? styles.statusBgError : styles.statusBgWait)]} />
                          <Text style={[styles.timelineStatus, item.synced === 1 ? styles.statusOk : (item.synced === -1 ? styles.statusError : styles.statusWait)]}>
                            {item.synced === 1 ? 'Đã đồng bộ' : (item.synced === -1 ? 'Lỗi đồng bộ' : 'Chờ đồng bộ')}
                          </Text>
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
  header: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border
  },
  headerTitle: { ...theme.typography.h2, color: theme.colors.textPrimary },
  backBtn: { padding: 8, marginLeft: -8 },
  scrollContent: { padding: theme.spacing.xl, paddingBottom: 100 },

  emptyState: { alignItems: 'center', marginTop: 40 },
  emptyText: { ...theme.typography.body, color: theme.colors.textTertiary },

  dateGroup: { marginBottom: theme.spacing.xxxl },
  dateHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: theme.spacing.lg },
  dateText: { ...theme.typography.h3, color: theme.colors.textSecondary },

  timeline: { flex: 1, marginLeft: 8 },
  timelineItem: { flexDirection: 'row', marginBottom: theme.spacing.lg },
  timelineGutter: { width: 32, alignItems: 'center' },
  timelineDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: theme.colors.primary, marginTop: 8, borderWidth: 2, borderColor: theme.colors.background },
  timelineLine: { width: 2, flex: 1, backgroundColor: theme.colors.surfaceElevated, marginTop: 4, marginBottom: -20 },
  timelineContentBox: { flex: 1, paddingLeft: theme.spacing.md, paddingBottom: theme.spacing.md },
  timelineHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  timelineActivity: { ...theme.typography.h3, fontSize: 16, color: theme.colors.textPrimary },
  timelineTime: { ...theme.typography.mono, color: theme.colors.textTertiary },
  timelineLocation: { ...theme.typography.body, color: theme.colors.textSecondary, marginBottom: theme.spacing.md },
  
  timelineImage: { width: '100%', height: 180, borderRadius: theme.radius.lg, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border },
  watermarkWrapper: { position: 'relative', marginBottom: theme.spacing.md },
  watermarkOverlay: { 
    position: 'absolute', bottom: 8, right: 8, 
    backgroundColor: 'rgba(0,0,0,0.6)', 
    paddingHorizontal: 8, paddingVertical: 4, 
    borderRadius: theme.radius.sm 
  },
  watermarkText: { ...theme.typography.mono, color: theme.colors.background, fontSize: 10, textAlign: 'right' },
  
  timelineStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusIndicator: { width: 6, height: 6, borderRadius: 3 },
  statusBgOk: { backgroundColor: theme.colors.success },
  statusBgWait: { backgroundColor: theme.colors.warning },
  statusBgError: { backgroundColor: theme.colors.danger },
  timelineStatus: { ...theme.typography.caption, fontSize: 12 },
  statusOk: { color: theme.colors.success },
  statusWait: { color: theme.colors.warning },
  statusError: { color: theme.colors.danger },
});
