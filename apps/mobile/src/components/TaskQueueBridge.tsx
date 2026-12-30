import { useEffect } from 'react';
import { startTaskQueueDrain } from '../services/TaskQueueDrain';

// B260: mounted once for every signed-in user, in or out of a shift. Sends task updates that were queued while offline.
export default function TaskQueueBridge() {
  useEffect(() => startTaskQueueDrain(), []);
  return null;
}
