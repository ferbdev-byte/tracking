import { useState, useEffect } from 'react';
import { calculateEmployeeStatus, StatusResult } from '@tracking/shared-types';

export interface EmployeeData {
  id: string;
  name: string;
  lastSeen: string | null;
  lastLocation: any | null;
  status: string;
  statusReason: string;
  secondsSinceLastGps: number | null;
  // Raw attendance required for calculation
  attendanceStartTimeMs: number | null;
  attendanceEndTimeMs: number | null;
}

export function useEmployeeStatuses(
  employees: EmployeeData[],
  liveMarkers: Record<string, { deviceTime: string, latitude: number, longitude: number }>
) {
  const [statuses, setStatuses] = useState<Record<string, StatusResult>>({});

  useEffect(() => {
    // Recalculate statuses every 5 seconds (Decay mechanism)
    const interval = setInterval(() => {
      const now = Date.now();
      const newStatuses: Record<string, StatusResult> = {};

      employees.forEach(emp => {
        // If there's a live marker, it overrides the API's lastSeen
        const liveGps = liveMarkers[emp.id];
        let latestGpsTimeMs = emp.lastSeen ? new Date(emp.lastSeen).getTime() : null;
        
        if (liveGps) {
          latestGpsTimeMs = new Date(liveGps.deviceTime).getTime();
        }

        newStatuses[emp.id] = calculateEmployeeStatus(
          now,
          latestGpsTimeMs,
          emp.attendanceStartTimeMs,
          emp.attendanceEndTimeMs
        );
      });

      setStatuses(newStatuses);
    }, 5000);

    return () => clearInterval(interval);
  }, [employees, liveMarkers]);

  return statuses;
}
