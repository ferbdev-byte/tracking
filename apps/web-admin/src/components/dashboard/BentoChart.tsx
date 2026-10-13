'use client';

import React from 'react';
import { LucianBarChart } from '../ui/LucianBarChart';

interface BentoChartProps {
  checkins?: Array<{
    deviceTime?: string;
    time?: string;
    createdAt?: string;
  }>;
  isLoading?: boolean;
}

/**
 * BentoChart - Nâng cấp sử dụng Lucian UX/UI 095 Morphing Bar Chart
 * Thể hiện lưu lượng check-in theo giờ GMT+7 hôm nay,
 * và xu hướng tuần / tháng từ dữ liệu báo cáo thật.
 */
export const BentoChart = React.memo(function BentoChart({
  checkins = [],
  isLoading = false,
}: BentoChartProps) {
  return <LucianBarChart checkins={checkins} isLoading={isLoading} />;
});

export default BentoChart;
