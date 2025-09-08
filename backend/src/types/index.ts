import { ObjectId } from 'mongodb';

export interface User {
  _id?: ObjectId;
  username: string;
  email: string;
  password: string;
  avatar?: string;
  isOnline: boolean;
  lastSeen: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface Room {
  _id?: ObjectId;
  name?: string;
  type: 'direct' | 'group';
  participants: ObjectId[];
  adminIds: ObjectId[];
  lastMessage?: ObjectId;
  lastActivity: Date;
  createdBy: ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface Message {
  _id?: ObjectId;
  roomId: ObjectId;
  senderId: ObjectId;
  content: string;
  messageType: 'text' | 'image' | 'file' | 'voice';
  replyTo?: ObjectId;
  isEdited: boolean;
  editedAt?: Date;
  deliveredTo: ObjectId[];
  readBy: ReadReceipt[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ReadReceipt {
  userId: ObjectId;
  readAt: Date;
}

export interface WSMessage {
  type: 'message' | 'direct_message' | 'typing' | 'stop_typing' | 'user_joined' | 'user_left' | 'message_delivered' | 'message_read' | 'room_created' | 'connection_established' | 'error';
  roomId?: string;
  data?: any;
  timestamp: string;
}

export interface WSUser {
  userId: string;
  username: string;
  isOnline: boolean;
}

export interface WSRoom {
  roomId: string;
  participants: WSUser[];
}

export interface AuthPayload {
  userId: string;
  username: string;
  email: string;
}

export interface JWTPayload extends AuthPayload {
  iat: number;
  exp: number;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  username: string;
  email: string;
  password: string;
}

export interface SendMessageRequest {
  roomId: string;
  content: string;
  messageType: 'text' | 'image' | 'file' | 'voice';
  replyTo?: string;
}

export interface CreateRoomRequest {
  name?: string;
  type: 'direct' | 'group';
  participantIds: string[];
}

export interface WebSocketConnection {
  ws: any;
  userId: string;
  username: string;
  rooms: Set<string>;
}

export interface WebSocketManager {
  connections: Map<string, WebSocketConnection>;
  roomConnections: Map<string, Set<string>>;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}