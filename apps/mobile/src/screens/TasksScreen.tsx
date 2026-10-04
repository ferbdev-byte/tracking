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
import { syncAll } from '../services/SyncService';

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

    return (
      <AnimatedButton 
        key={task.id} 
        style={styles.taskCard}
        onPress={() => navigation.navigate('TaskDetail', { task })}
      >
        <LinearGradient
          colors={
            isCompleted 
              ? [theme.colors.success + '1A', theme.colors.surface] 
              : isInProgress
                ? [theme.colors.primary + '1A', theme.colors.surface]
                : [theme.colors.surface, theme.colors.surface]
          }
          style={styles.taskCardInner}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        >
          <View style={styles.taskHeader}>
            <View style={styles.titleContainer}>
              <Text style={styles.taskName}>{task.name}</Text>
              <View style={[styles.statusBadge, { backgroundColor: getStatusColor(task.status) + '1A' }]}>
                <Text style={[styles.statusText, { color: getStatusColor(task.status) }]}>{getStatusText(task.status)}</Text>
              </View>
            </View>
            <ChevronRight size={20} color={theme.colors.textTertiary} />
          </View>
          
          {task.description ? (
            <Text style={styles.taskDesc} numberOfLines={2}>{task.description}</Text>
          ) : null}

          <View style={styles.taskFooter}>
            <View style={styles.footerItem}>
              <MapPin size={14} color={theme.colors.textSecondary} />
              <Text style={styles.footerText}>{completedPoints}/{totalPoints} điểm</Text>
            </View>
            <View style={styles.footerItem}>
              <Clock size={14} color={theme.colors.textSecondary} />
              <Text style={styles.footerText}>{new Date(task.createdAt).toLocaleDateString('vi-VN')}</Text>
            </View>
          </View>
        </LinearGradient>
      </AnimatedButton>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Nhiệm vụ</Text>
        <TouchableOpacity onPress={handleRefresh} style={styles.iconBtn}>
          <ClipboardList size={24} color={theme.colors.textPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {tasks.length === 0 ? (
          <View style={styles.emptyState}>
            <CheckCircle size={48} color={theme.colors.border} />
            <Text style={styles.emptyText}>Bạn chưa có nhiệm vụ nào.</Text>
          </View>
        ) : (
          tasks.map(renderTask)
        )}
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
  headerTitle: { ...theme.typography.h1, color: theme.colors.textPrimary },
  iconBtn: {
    width: 44, height: 44,
    borderRadius: theme.radius.full,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center', alignItems: 'center',
    ...theme.shadows.soft
  },
  scrollContent: { paddingHorizontal: theme.spacing.xl, paddingBottom: 100 },
  taskCard: {
    marginBottom: theme.spacing.md,
    borderRadius: theme.radius.xl,
    ...theme.shadows.float,
    backgroundColor: theme.colors.surface,
  },
  taskCardInner: {
    padding: theme.spacing.lg,
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  taskHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: theme.spacing.sm,
  },
  titleContainer: { flex: 1, paddingRight: theme.spacing.md },
  taskName: { ...theme.typography.h2, color: theme.colors.textPrimary, marginBottom: 8 },
  statusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8, paddingVertical: 4,
    borderRadius: theme.radius.sm,
  },
  statusText: { ...theme.typography.caption, fontWeight: '700' },
  taskDesc: { ...theme.typography.body, color: theme.colors.textSecondary, marginBottom: theme.spacing.md },
  taskFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.lg,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingTop: theme.spacing.sm,
    marginTop: theme.spacing.xs,
  },
  footerItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  footerText: { ...theme.typography.caption, color: theme.colors.textSecondary },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  emptyText: { ...theme.typography.body, color: theme.colors.textSecondary, marginTop: theme.spacing.md },
});
