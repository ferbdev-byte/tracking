import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { theme } from '../theme';
import { Task, TaskPoint, queueTaskUpdate, syncTaskUpdates } from '../services/TaskQueue';
import { CheckCircle2, Circle, MapPin, Play, Check } from 'lucide-react-native';
import AnimatedButton from '../components/AnimatedButton';
import FieldHeader from '../components/FieldHeader';
import FieldStatusBadge from '../components/FieldStatusBadge';

export default function TaskDetailScreen({ route, navigation }: any) {
  const [task, setTask] = useState<Task>(route.params.task);
  const [userId, setUserId] = useState<string | null>(route.params?.userId || null);

  useEffect(() => {
    if (!userId) {
      AsyncStorage.getItem('user').then(u => {
        if (u) {
          try {
            const parsed = JSON.parse(u);
            if (parsed?.id) setUserId(parsed.id);
          } catch {}
        }
      }).catch(() => {});
    }
  }, [userId]);

  const handleUpdateTaskStatus = async (newStatus: string) => {
    try {
      await queueTaskUpdate('TASK', task.id, newStatus, userId);
      setTask({ ...task, status: newStatus });
      syncTaskUpdates(userId).catch(() => {});
    } catch (e) {
      Alert.alert('Lỗi', 'Không thể cập nhật trạng thái');
    }
  };

  const handleUpdatePointStatus = async (pointId: string, newStatus: string) => {
    try {
      await queueTaskUpdate('POINT', pointId, newStatus, userId);
      const newPoints = task.points.map(p => p.id === pointId ? { ...p, status: newStatus } : p);
      setTask({ ...task, points: newPoints });
      syncTaskUpdates(userId).catch(() => {});
    } catch (e) {
      Alert.alert('Lỗi', 'Không thể cập nhật điểm đến');
    }
  };

  const renderPoint = (point: TaskPoint, index: number) => {
    const isCompleted = point.status === 'COMPLETED';
    return (
      <View key={point.id} style={styles.pointRow}>
        <View style={styles.timelineCol}>
          {isCompleted ? (
            <View style={styles.iconCircleCompleted}>
              <CheckCircle2 size={20} color={theme.colors.textInverted} strokeWidth={2.4} />
            </View>
          ) : (
            <View style={styles.iconCirclePending}>
              <Circle size={16} color={theme.colors.textTertiary} strokeWidth={2} />
            </View>
          )}
          {index < task.points.length - 1 && <View style={styles.timelineLine} />}
        </View>
        <View style={styles.pointContent}>
          <Text style={styles.pointName}>{point.name}</Text>
          <Text style={styles.pointCoords}>
            {point.latitude.toFixed(5)}, {point.longitude.toFixed(5)}
          </Text>
          {!isCompleted && (
            <AnimatedButton 
              style={styles.checkinBtnWrapper}
              onPress={() => handleUpdatePointStatus(point.id, 'COMPLETED')}
              accessibilityRole="button"
              accessibilityLabel={`Đánh dấu đã đến điểm ${point.name}`}
            >
              <View style={styles.checkinBtn}>
                <MapPin size={14} color={theme.colors.primary} style={{ marginRight: 6 }} />
                <Text style={styles.checkinBtnText}>Đánh dấu đã đến</Text>
              </View>
            </AnimatedButton>
          )}
        </View>
      </View>
    );
  };

  let badgeStatus: 'success' | 'info' | 'neutral' = 'neutral';
  let badgeLabel = 'Chờ xử lý';
  if (task.status === 'COMPLETED') {
    badgeStatus = 'success';
    badgeLabel = 'Hoàn thành';
  } else if (task.status === 'IN_PROGRESS') {
    badgeStatus = 'info';
    badgeLabel = 'Đang thực hiện';
  }

  return (
    <ScreenReveal><SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <FieldHeader 
        title="Chi tiết công việc"
        subtitle={task.name}
        onBack={() => navigation.goBack()}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Info Card */}
        <View style={styles.infoCard}>
          <View style={styles.statusRow}>
            <FieldStatusBadge label={badgeLabel} status={badgeStatus} />
          </View>
          <Text style={styles.taskName}>{task.name}</Text>
          {task.description ? <Text style={styles.taskDesc}>{task.description}</Text> : null}
          
          <View style={styles.statusActions}>
            {task.status === 'PENDING' && (
              <AnimatedButton 
                style={styles.actionBtnWrapper}
                onPress={() => handleUpdateTaskStatus('IN_PROGRESS')}
                accessibilityRole="button"
                accessibilityLabel="Bắt đầu làm nhiệm vụ"
              >
                <LinearGradient
                  colors={[theme.colors.primary, theme.colors.primaryDark]}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                  style={[styles.actionBtn, theme.shadows.float]}
                >
                  <Play size={18} color={theme.colors.textInverted} fill="#FFFFFF" style={{ marginRight: 8 }} />
                  <Text style={styles.actionBtnText}>BẮT ĐẦU LÀM</Text>
                </LinearGradient>
              </AnimatedButton>
            )}
            {task.status === 'IN_PROGRESS' && (
              <AnimatedButton 
                style={styles.actionBtnWrapper}
                onPress={() => handleUpdateTaskStatus('COMPLETED')}
                accessibilityRole="button"
                accessibilityLabel="Hoàn thành nhiệm vụ"
              >
                <LinearGradient
                  colors={[theme.colors.success, theme.colors.successDark]}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                  style={[styles.actionBtn, { ...theme.shadows.soft }]}
                >
                  <Check size={20} color={theme.colors.textInverted} strokeWidth={2.4} style={{ marginRight: 8 }} />
                  <Text style={styles.actionBtnText}>HOÀN THÀNH VIỆC</Text>
                </LinearGradient>
              </AnimatedButton>
            )}
          </View>
        </View>

        <Text style={styles.sectionTitle}>Các điểm cần đến ({task.points?.length || 0})</Text>
        <View style={styles.timelineContainer}>
          {task.points?.sort((a, b) => a.order - b.order).map(renderPoint)}
        </View>
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  scrollContent: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 100 },
  infoCard: {
    backgroundColor: theme.colors.surface,
    padding: 20,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 20,
    ...theme.shadows.card,
  },
  statusRow: {
    marginBottom: 10,
  },
  taskName: {
    fontSize: 20,
    fontWeight: '800',
    color: theme.colors.textPrimary,
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  taskDesc: {
    fontSize: 14.5,
    fontWeight: '500',
    color: theme.colors.textSecondary,
    lineHeight: 22,
    marginBottom: 18,
  },
  statusActions: {
    flexDirection: 'row',
    marginTop: 4,
  },
  actionBtnWrapper: {
    flex: 1,
  },
  actionBtn: {
    height: 52,
    borderRadius: theme.radius.md,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: theme.colors.textInverted,
    letterSpacing: 0.5,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.colors.textPrimary,
    marginBottom: 12,
    letterSpacing: -0.2,
  },
  timelineContainer: {
    backgroundColor: theme.colors.surface,
    padding: 20,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadows.soft,
  },
  pointRow: {
    flexDirection: 'row',
    minHeight: 76,
  },
  timelineCol: {
    width: 36,
    alignItems: 'center',
  },
  iconCircleCompleted: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.colors.success,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconCirclePending: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.colors.surfaceElevated,
    borderWidth: 1.5,
    borderColor: theme.colors.borderStrong,
    justifyContent: 'center',
    alignItems: 'center',
  },
  timelineLine: {
    flex: 1,
    width: 2,
    backgroundColor: theme.colors.borderStrong,
    marginVertical: 4,
  },
  pointContent: {
    flex: 1,
    paddingBottom: 20,
    paddingLeft: 8,
  },
  pointName: {
    fontSize: 15.5,
    fontWeight: '700',
    color: theme.colors.textPrimary,
    marginBottom: 4,
  },
  pointCoords: {
    fontSize: 13,
    fontWeight: '500',
    color: theme.colors.textTertiary,
    marginBottom: 10,
    fontFamily: theme.typography.mono.fontFamily,
  },
  checkinBtnWrapper: {
    alignSelf: 'flex-start',
  },
  checkinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primaryGlow,
    borderWidth: 1,
    borderColor: 'rgba(255, 130, 72, 0.3)',
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: theme.radius.full,
    minHeight: 38,
  },
  checkinBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.primary,
  },
});
