import React, { useState, useEffect } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Clock } from "lucide-react-native";
import { theme } from "../theme";

export const VietnamClock: React.FC<{ style?: any }> = React.memo(({ style }) => {
  const [timeStr, setTimeStr] = useState(() => {
    return new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date());
  });

  const [dateStr] = useState(() => {
    return new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      weekday: "long",
      day: "numeric",
      month: "numeric",
    }).format(new Date());
  });

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setTimeStr(
        new Intl.DateTimeFormat("vi-VN", {
          timeZone: "Asia/Ho_Chi_Minh",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }).format(now)
      );
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  return (
    <View style={[styles.container, style]}>
      <View style={styles.badge}>
        <Clock size={12} color={theme.colors.primary} />
        <Text style={styles.dateText}>{dateStr}</Text>
      </View>
      <Text style={styles.clockText}>{timeStr}</Text>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    alignItems: "flex-start",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: "rgba(10, 126, 164, 0.12)",
    marginBottom: 4,
    borderWidth: 1,
    borderColor: "rgba(10, 126, 164, 0.25)",
  },
  dateText: {
    fontSize: 11,
    fontWeight: "700",
    color: theme.colors.primary,
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  clockText: {
    fontSize: 24,
    fontWeight: "800",
    color: "#f8fafc",
    letterSpacing: 1,
    fontVariant: ["tabular-nums"],
  },
});

export default VietnamClock;
