import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, ScrollView } from 'react-native';
import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { theme } from '../theme';

interface DatePickerModalProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (date: string) => void; // YYYY-MM-DD
  minDate?: string; // YYYY-MM-DD
}

const DAYS_IN_WEEK = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export default function DatePickerModal({ visible, onClose, onSelect, minDate }: DatePickerModalProps) {
  const [currentDate, setCurrentDate] = useState(new Date());

  const getDaysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
  const getFirstDayOfMonth = (year: number, month: number) => {
    let day = new Date(year, month, 1).getDay();
    // JS getDay(): 0 is Sunday, 1 is Monday
    // We want Monday = 0, Sunday = 6
    return day === 0 ? 6 : day - 1;
  };

  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth();

  const handlePrevMonth = () => {
    setCurrentDate(new Date(currentYear, currentMonth - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(currentYear, currentMonth + 1, 1));
  };

  const handleSelectDay = (day: number) => {
    const d = new Date(currentYear, currentMonth, day);
    // adjust timezone offset to avoid JS date bug when formatting
    const offset = d.getTimezoneOffset() * 60000;
    const localDate = new Date(d.getTime() - offset);
    const dateStr = localDate.toISOString().split('T')[0];
    
    if (minDate && dateStr < minDate) {
      return; // disabled
    }
    onSelect(dateStr);
    onClose();
  };

  const daysInMonth = getDaysInMonth(currentYear, currentMonth);
  const firstDay = getFirstDayOfMonth(currentYear, currentMonth);

  const daysGrid = useMemo(() => {
    const grid = [];
    for (let i = 0; i < firstDay; i++) {
      grid.push(<View key={`empty-${i}`} style={styles.dayCell} />);
    }
    for (let i = 1; i <= daysInMonth; i++) {
      const d = new Date(currentYear, currentMonth, i);
      const offset = d.getTimezoneOffset() * 60000;
      const dateStr = new Date(d.getTime() - offset).toISOString().split('T')[0];
      const isDisabled = minDate ? dateStr < minDate : false;

      grid.push(
        <TouchableOpacity
          key={i}
          style={[styles.dayCell, isDisabled && styles.disabledCell]}
          onPress={() => handleSelectDay(i)}
          disabled={isDisabled}
        >
          <Text style={[styles.dayText, isDisabled && styles.disabledText]}>{i}</Text>
        </TouchableOpacity>
      );
    }
    return grid;
  }, [currentYear, currentMonth, minDate]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalContainer}>
          <View style={styles.header}>
            <Text style={styles.title}>Chọn ngày</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <X size={24} color={theme.colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.monthSelector}>
            <TouchableOpacity onPress={handlePrevMonth} style={styles.arrowBtn}>
              <ChevronLeft size={24} color={theme.colors.primary} />
            </TouchableOpacity>
            <Text style={styles.monthText}>Tháng {currentMonth + 1}, {currentYear}</Text>
            <TouchableOpacity onPress={handleNextMonth} style={styles.arrowBtn}>
              <ChevronRight size={24} color={theme.colors.primary} />
            </TouchableOpacity>
          </View>

          <View style={styles.weekDays}>
            {DAYS_IN_WEEK.map(day => (
              <Text key={day} style={styles.weekDayText}>{day}</Text>
            ))}
          </View>

          <View style={styles.grid}>
            {daysGrid}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20
  },
  modalContainer: {
    backgroundColor: '#1A2030',
    borderRadius: 16,
    width: '100%',
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: theme.colors.textPrimary
  },
  closeBtn: {
    padding: 5
  },
  monthSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15
  },
  monthText: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.textPrimary
  },
  arrowBtn: {
    padding: 10
  },
  weekDays: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    paddingBottom: 10,
    marginBottom: 10
  },
  weekDayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.textSecondary
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },
  dayText: {
    fontSize: 15,
    color: theme.colors.textPrimary
  },
  disabledCell: {
    opacity: 0.3
  },
  disabledText: {
    color: theme.colors.textTertiary
  }
});
