import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { theme } from '../theme';
import { Task, TaskPoint, queueTaskUpdate, syncTaskUpdates } from '../services/TaskQueue';
import { ChevronLeft, MapPin, CheckCircle, Navigation, Circle } from 'lucide-react-native';
import AnimatedButton from '../components/AnimatedButton';

export default function TaskDetailScreen({ route, navigation }: any) {
  const [task, setTask] = useState<Task>(route.params.task);

  const handleUpdateTaskStatus = async (newStatus: string) => {
    try {
      await queueTaskUpdate('TASK', task.id, newStatus);
      setTask({ ...task, status: newStatus });
      syncTaskUpdates().catch(() => {});
    } catch (e) {
      Alert.alert('Lỗi', 'Không thể cập nhật trạng thái');
    }
  };

  const handleUpdatePointStatus = async (pointId: string, newStatus: string) => {
    try {
      await queueTaskUpdate('POINT', pointId, newStatus);
      const newPoints = task.points.map(p => p.id === pointId ? { ...p, status: newStatus } : p);
      setTask({ ...task, points: newPoints });
      syncTaskUpdates().catch(() => {});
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
            <CheckCircle size={24} color={theme.colors.success} />
          ) : (
            <Circle size={24} color={theme.colors.border} />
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
              style={styles.checkinBtn}
              onPress={() => handleUpdatePointStatus(point.id, 'COMPLETED')}
            >
              <Text style={styles.checkinBtnText}>Đánh dấu đã đến</Text>
            </AnimatedButton>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
          <ChevronLeft size={24} color={theme.colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Chi tiết công việc</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.infoCard}>
          <Text style={styles.taskName}>{task.name}</Text>
          {task.description ? <Text style={styles.taskDesc}>{task.description}</Text> : null}
          
          <View style={styles.statusActions}>
            {task.status === 'PENDING' && (
              <AnimatedButton 
                style={[styles.actionBtn, { backgroundColor: theme.colors.primary }]}
                onPress={() => handleUpdateTaskStatus('IN_PROGRESS')}
              >
                <Text style={styles.actionBtnText}>Bắt đầu làm</Text>
              </AnimatedButton>
            )}
            {task.status === 'IN_PROGRESS' && (
              <AnimatedButton 
                style={[styles.actionBtn, { backgroundColor: theme.colors.success }]}
                onPress={() => handleUpdateTaskStatus('COMPLETED')}
              >
                <Text style={styles.actionBtnText}>Hoàn thành việc</Text>
              </AnimatedButton>
            )}
          </View>
        </View>

        <Text style={styles.sectionTitle}>Các điểm cần đến</Text>
        <View style={styles.timelineContainer}>
          {task.points?.sort((a, b) => a.order - b.order).map(renderPoint)}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.lg,
  },
  headerTitle: { ...theme.typography.h2, color: theme.colors.textPrimary },
  iconBtn: {
    width: 44, height: 44,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center', alignItems: 'center',
    ...theme.shadows.soft
  },
  scrollContent: { paddingHorizontal: theme.spacing.xl, paddingBottom: 100 },
  infoCard: {
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.xl,
    borderRadius: theme.radius.xl,
    borderWidth: 1, borderColor: theme.colors.border,
    marginBottom: theme.spacing.xl,
  },
  taskName: { ...theme.typography.h1, fontSize: 24, color: theme.colors.textPrimary, marginBottom: 8 },
  taskDesc: { ...theme.typography.body, color: theme.colors.textSecondary, marginBottom: 16 },
  statusActions: { flexDirection: 'row', gap: theme.spacing.md },
  actionBtn: { flex: 1, height: 48, borderRadius: theme.radius.md, justifyContent: 'center', alignItems: 'center' },
  actionBtnText: { ...theme.typography.h3, color: '#0f172a' },
  sectionTitle: { ...theme.typography.h2, color: theme.colors.textPrimary, marginBottom: theme.spacing.lg },
  timelineContainer: {
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.xl,
    borderRadius: theme.radius.xl,
    borderWidth: 1, borderColor: theme.colors.border,
  },
  pointRow: { flexDirection: 'row', minHeight: 80 },
  timelineCol: { width: 40, alignItems: 'center' },
  timelineLine: { flex: 1, width: 2, backgroundColor: theme.colors.border, marginVertical: 4 },
  pointContent: { flex: 1, paddingBottom: theme.spacing.xl },
  pointName: { ...theme.typography.h3, color: theme.colors.textPrimary, marginBottom: 4 },
  pointCoords: { ...theme.typography.caption, color: theme.colors.textTertiary, marginBottom: 12 },
  checkinBtn: {
    backgroundColor: theme.colors.primary + '20',
    paddingVertical: 8, paddingHorizontal: 16,
    borderRadius: theme.radius.full,
    alignSelf: 'flex-start',
  },
  checkinBtnText: { ...theme.typography.caption, fontWeight: '700', color: theme.colors.primary },
});
