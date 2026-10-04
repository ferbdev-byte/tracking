export interface User {
  id: string;
  username: string;
  role: 'ADMIN' | 'USER';
}

export interface Task {
  id: string;
  name: string;
  description?: string;
  assignedTo: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
  createdAt: Date;
}

export interface TaskPoint {
  id: string;
  taskId: string;
  name: string;
  latitude: number;
  longitude: number;
  order: number;
  status: 'PENDING' | 'ARRIVED' | 'COMPLETED';
}

export interface LocationPayload {
  eventId?: string;
  userId: string;
  taskId?: string;
  latitude: number;
  longitude: number;
  accuracy?: number;
  speed?: number;
  heading?: number;
  deviceTime: string; // ISO String
}

export interface CheckinPayload {
  eventId?: string;
  userId: string;
  latitude: number;
  longitude: number;
  accuracy?: number;
  deviceTime: string; // ISO String
  // image will be sent as multipart/form-data
}

export * from './status';
