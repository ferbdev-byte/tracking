import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MapPin, Navigation, Signal, ArrowRight, CheckCircle2 } from 'lucide-react-native';

export default function HomeScreen({ navigation }: any) {
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        
        {/* Header Section */}
        <View style={styles.header}>
          <View style={styles.userInfo}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>A</Text>
            </View>
            <View>
              <Text style={styles.greeting}>Xin chào,</Text>
              <Text style={styles.username}>Nguyễn Văn A</Text>
            </View>
          </View>
          <View style={styles.statusBadge}>
            <Signal color="#059669" size={14} />
            <Text style={styles.statusText}>Online</Text>
          </View>
        </View>

        {/* System Status Cards */}
        <Text style={styles.sectionTitle}>Trạng thái hệ thống</Text>
        <View style={styles.statusGrid}>
          <View style={[styles.statusCard, styles.gpsCard]}>
            <View style={styles.statusCardHeader}>
              <View style={styles.iconContainerBlue}>
                <MapPin color="#2563EB" size={20} />
              </View>
              <Text style={styles.statusValueBlue}>Sẵn sàng</Text>
            </View>
            <Text style={styles.statusLabel}>Kết nối GPS</Text>
          </View>

          <View style={[styles.statusCard, styles.syncCard]}>
            <View style={styles.statusCardHeader}>
              <View style={styles.iconContainerGreen}>
                <Navigation color="#059669" size={20} />
              </View>
              <Text style={styles.statusValueGreen}>Hoàn tất</Text>
            </View>
            <Text style={styles.statusLabel}>Đồng bộ Server</Text>
          </View>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: '#F8FAFC' 
  },
  content: { 
    padding: 24, 
    paddingTop: 16,
    paddingBottom: 40 
  },
  
  header: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    marginBottom: 32 
  },
  userInfo: { 
    flexDirection: 'row', 
    alignItems: 'center' 
  },
  avatar: { 
    width: 48, 
    height: 48, 
    borderRadius: 24, 
    backgroundColor: '#E2E8F0', 
    justifyContent: 'center', 
    alignItems: 'center', 
    marginRight: 12 
  },
  avatarText: { 
    color: '#475569', 
    fontSize: 20, 
    fontWeight: '700' 
  },
  greeting: { 
    fontSize: 14, 
    color: '#64748B', 
    marginBottom: 2 
  },
  username: { 
    fontSize: 20, 
    fontWeight: '800', 
    color: '#0F172A',
    letterSpacing: -0.5
  },
  
  statusBadge: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#D1FAE5', 
    paddingHorizontal: 10, 
    paddingVertical: 6, 
    borderRadius: 12 
  },
  statusText: { 
    color: '#059669', 
    fontWeight: '600', 
    marginLeft: 6, 
    fontSize: 13 
  },
  
  sectionTitle: { 
    fontSize: 18, 
    fontWeight: '700', 
    color: '#0F172A', 
    marginBottom: 16,
    letterSpacing: -0.5
  },
  
  statusGrid: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    marginBottom: 32 
  },
  statusCard: { 
    flex: 1, 
    backgroundColor: '#FFFFFF', 
    borderRadius: 20, 
    padding: 16, 
    ...Platform.select({
      ios: { shadowColor: '#94A3B8', shadowOpacity: 0.15, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
      android: { elevation: 2 }
    })
  },
  gpsCard: { marginRight: 8 },
  syncCard: { marginLeft: 8 },
  statusCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12
  },
  iconContainerBlue: { 
    width: 40, 
    height: 40, 
    borderRadius: 12, 
    backgroundColor: '#EFF6FF', 
    justifyContent: 'center', 
    alignItems: 'center' 
  },
  iconContainerGreen: { 
    width: 40, 
    height: 40, 
    borderRadius: 12, 
    backgroundColor: '#ECFDF5', 
    justifyContent: 'center', 
    alignItems: 'center' 
  },
  statusLabel: { 
    fontSize: 13, 
    color: '#64748B', 
    fontWeight: '500' 
  },
  statusValueBlue: { 
    fontSize: 14, 
    fontWeight: '700', 
    color: '#2563EB' 
  },
  statusValueGreen: { 
    fontSize: 14, 
    fontWeight: '700', 
    color: '#059669' 
  },

  taskSectionHeader: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    marginBottom: 16 
  },
  seeAllText: { 
    color: '#2563EB', 
    fontWeight: '600', 
    fontSize: 14 
  },
  
  taskCard: { 
    backgroundColor: '#FFFFFF', 
    borderRadius: 24, 
    padding: 20, 
    ...Platform.select({
      ios: { shadowColor: '#94A3B8', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
      android: { elevation: 3 }
    })
  },
  taskHeader: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'flex-start', 
    marginBottom: 12 
  },
  taskName: { 
    fontSize: 17, 
    fontWeight: '700', 
    color: '#0F172A', 
    flex: 1, 
    marginRight: 12, 
    lineHeight: 24,
    letterSpacing: -0.5 
  },
  badgePending: { 
    backgroundColor: '#FEF3C7', 
    paddingHorizontal: 10, 
    paddingVertical: 6, 
    borderRadius: 10 
  },
  badgeTextPending: { 
    color: '#D97706', 
    fontSize: 12, 
    fontWeight: '700' 
  },
  taskDesc: { 
    fontSize: 14, 
    color: '#475569', 
    marginBottom: 20, 
    lineHeight: 22 
  },
  divider: { 
    height: 1, 
    backgroundColor: '#F1F5F9', 
    marginBottom: 16 
  },
  taskFooter: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center' 
  },
  footerItem: { 
    flexDirection: 'row', 
    alignItems: 'center' 
  },
  taskPoints: { 
    fontSize: 13, 
    fontWeight: '600', 
    color: '#64748B' 
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12
  },
  actionButtonText: {
    color: '#2563EB',
    fontSize: 13,
    fontWeight: '700',
    marginRight: 4
  }
});
