import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { theme } from '../theme';
import { fetchTasks, Task } from '../services/TaskQueue';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ClipboardList, CheckCircle, Clock, MapPin, ChevronRight, PlayCircle } from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import AnimatedButton from '../components/AnimatedButton';
import FieldStatusBadge from '../components/FieldStatusBadge';
import FieldEmptyState from '../components/FieldEmptyState';
import { syncAll } from '../services/SyncService';
import { CUSTOM_TAB_BAR_HEIGHT } from '../navigation/AppNavigator';

export default function TasksScreen({ navigation }: any) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      let uid = userId;
      if (!uid) {
        const cachedUser = await AsyncStorage.getItem('user');
        if (cachedUser) {
          const parsed = JSON.parse(cachedUser);
          uid = parsed.id;
          setUserId(uid);
        }
      }

      if (uid) {
        const data = await fetchTasks(uid);
        setTasks(data);
      }
    } catch (e) {
      console.warn('Failed to load tasks UI', e);
    } finally {
      setRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    if (userId) {
      try {
        await syncAll(userId);
      } catch (e) {}
    }
    await loadData();
  };

  const getStatusColor = (status: string) => {
    switch(status) {
      case 'COMPLETED': return theme.colors.success;
      case 'IN_PROGRESS': return theme.colors.primary;
      default: return theme.colors.textSecondary;
    }
  };

  const getStatusText = (status: string) => {
    switch(status) {
      case 'COMPLETED': return 'Hoàn thành';
      case 'IN_PROGRESS': return 'Đang xử lý';
      default: return 'Chờ xử lý';
    }
  };

  const renderTask = (task: Task) => {
    const isCompleted = task.status === 'COMPLETED';
    const isInProgress = task.status === 'IN_PROGRESS';
    const totalPoints = task.points?.length || 0;
    const completedPoints = task.points?.filter(p => p.status === 'COMPLETED').length || 0;
    const progressPercent = totalPoints > 0 ? (completedPoints / totalPoints) * 100 : 0;

    let badgeStatus: 'success' | 'info' | 'neutral' = 'neutral';
    if (isCompleted) badgeStatus = 'success';
    else if (isInProgress) badgeStatus = 'info';

    return (
      <AnimatedButton 
        key={task.id} 
        style={styles.taskCardWrapper}
        onPress={() => navigation.navigate('TaskDetail', { task, userId })}
        accessibilityRole="button"
        accessibilityLabel={`Nhiệm vụ: ${task.name}`}
      >
        <View style={styles.taskCard}>
          <View style={styles.taskHeader}>
            <View style={styles.titleContainer}>
              <Text style={styles.taskName}>{task.name}</Text>
              <FieldStatusBadge 
                label={getStatusText(task.status)}
                status={badgeStatus}
              />
            </View>
            <ChevronRight size={20} color={theme.colors.textTertiary} />
          </View>
          
          {task.description ? (
            <Text style={styles.taskDesc} numberOfLines={2}>{task.description}</Text>
          ) : null}

          {/* Progress Bar */}
          {totalPoints > 0 && (
            <View style={styles.progressBarWrapper}>
              <View style={[styles.progressBarFill, { width: `${progressPercent}%`, backgroundColor: isCompleted ? theme.colors.success : theme.colors.primary }]} />
            </View>
          )}

          <View style={styles.taskFooter}>
            <View style={styles.footerItem}>
              <MapPin size={15} color={theme.colors.textSecondary} />
              <Text style={styles.footerText}>{completedPoints}/{totalPoints} điểm hẹn</Text>
            </View>
            <View style={styles.footerItem}>
              <Clock size={15} color={theme.colors.textSecondary} />
              <Text style={styles.footerText}>{new Date(task.createdAt).toLocaleDateString('vi-VN')}</Text>
            </View>
          </View>
        </View>
      </AnimatedButton>
    );
  };

  return (
    <ScreenReveal><SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerSubtitle}>DANH SÁCH CÔNG VIỆC</Text>
          <Text style={styles.headerTitle}>Nhiệm vụ</Text>
        </View>
        <TouchableOpacity 
          onPress={handleRefresh} 
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="Làm mới danh sách nhiệm vụ"
        >
          <ClipboardList size={22} color={theme.colors.textPrimary} strokeWidth={2.2} />
        </TouchableOpacity>
      </View>

      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {tasks.length === 0 ? (
          <FieldEmptyState
            icon={<ClipboardList size={28} color={theme.colors.primary} />}
            title="Chưa có nhiệm vụ"
            description="Bạn hiện tại chưa có nhiệm vụ nào được phân công. Hãy kiểm tra lại sau hoặc kéo xuống để làm mới."
          />
        ) : (
          tasks.map(renderTask)
        )}
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  headerSubtitle: {
    fontSize: 11.5,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    letterSpacing: 1.2,
    marginBottom: 2,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: theme.colors.textPrimary,
    letterSpacing: -0.5,
  },
  iconBtn: {
    width: theme.touchTarget.iconButtonSize,
    height: theme.touchTarget.iconButtonSize,
    borderRadius: theme.radius.sm,
    backgroundColor: theme.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: CUSTOM_TAB_BAR_HEIGHT + 24,
  },
  taskCardWrapper: {
    marginBottom: 14,
    width: '100%',
  },
  taskCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadows.soft,
  },
  taskHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  titleContainer: {
    flex: 1,
    gap: 8,
    marginRight: 10,
  },
  taskName: {
    fontSize: 16.5,
    fontWeight: '800',
    color: theme.colors.textPrimary,
    letterSpacing: -0.2,
  },
  taskDesc: {
    fontSize: 14,
    fontWeight: '500',
    color: theme.colors.textSecondary,
    lineHeight: 20,
    marginBottom: 14,
  },
  progressBarWrapper: {
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.colors.surfaceElevated,
    overflow: 'hidden',
    marginBottom: 14,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  taskFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  footerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  footerText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
});
