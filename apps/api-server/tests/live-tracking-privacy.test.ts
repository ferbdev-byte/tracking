import { privateLiveDashboard, privateLiveEvent, privateLiveEmployees } from '../src/utils/liveTrackingPrivacy';
const at = (time: string) => Date.parse(`2026-10-27T${time}+07:00`);
test.each(['07:29:59','11:30:00','12:59:59','17:30:00','23:00:00'])('cached dashboard and late socket event cannot expose coordinates at %s', time => {
 const item = { userId: 'dummy', latitude: 1, longitude: 2, type: 'CHECK_IN' };
 const cache = { liveCount: 1, recentCount: 2, staleCount: 3, recentCheckins: [item], recentActivities: [item] };
 const now = at(time);
 expect(privateLiveEvent('user_location_update', item, now)).toBeNull();
 for (const event of ['new_activity','new_checkin','geofence_violation']) expect(privateLiveEvent(event, item, now)).toEqual({ ...item, latitude: null, longitude: null });
 const response = privateLiveDashboard(cache, now, at('10:00:00')); // snapshot computed during working hours
 expect(response.recentCheckins).toEqual([]);
 expect(response.recentActivities[0].latitude).toBeNull();
 expect(response.liveCount).toBe(0);
 expect(cache.recentActivities[0].latitude).toBe(1);
 const roster = [{ role:'IT', allowTrackingWithoutShift:true, lastKnownLocation:item, checkinLocation:item }];
 expect(privateLiveEmployees(roster, now)[0].lastKnownLocation).toBeNull();
 expect(roster[0].lastKnownLocation).toBe(item);
});
test.each(['07:30:00','11:29:59','13:00:00','17:29:59'])('work-hour payload retained at %s', time => {
 const data = { latitude: 1, longitude: 2 };
 expect(privateLiveEvent('user_location_update', data, at(time))).toBe(data);
});
