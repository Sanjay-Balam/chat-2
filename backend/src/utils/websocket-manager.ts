import { ServerWebSocket } from 'bun';
import { WebSocketConnection, WebSocketManager, WSMessage } from '@/types';
import { wsAuthMiddleware } from '@/middleware/auth';

export class ChatWebSocketManager implements WebSocketManager {
  connections = new Map<string, WebSocketConnection>();
  roomConnections = new Map<string, Set<string>>();

  addConnection(ws: ServerWebSocket<any>, userId: string, username: string): void {
    const connection: WebSocketConnection = {
      ws,
      userId,
      username,
      rooms: new Set()
    };

    this.connections.set(userId, connection);
    console.log(`User ${username} (${userId}) connected`);
  }

  removeConnection(userId: string): void {
    const connection = this.connections.get(userId);
    if (connection) {
      connection.rooms.forEach(roomId => {
        this.leaveRoom(userId, roomId);
      });
      this.connections.delete(userId);
      console.log(`User ${connection.username} (${userId}) disconnected`);
    }
  }

  joinRoom(userId: string, roomId: string): boolean {
    const connection = this.connections.get(userId);
    if (!connection) return false;

    connection.rooms.add(roomId);

    if (!this.roomConnections.has(roomId)) {
      this.roomConnections.set(roomId, new Set());
    }
    this.roomConnections.get(roomId)!.add(userId);

    this.broadcastToRoom(roomId, {
      type: 'user_joined',
      roomId,
      data: {
        userId,
        username: connection.username
      },
      timestamp: new Date().toISOString()
    }, userId);

    console.log(`User ${connection.username} joined room ${roomId}`);
    return true;
  }

  leaveRoom(userId: string, roomId: string): boolean {
    const connection = this.connections.get(userId);
    if (!connection) return false;

    connection.rooms.delete(roomId);

    const roomUsers = this.roomConnections.get(roomId);
    if (roomUsers) {
      roomUsers.delete(userId);
      if (roomUsers.size === 0) {
        this.roomConnections.delete(roomId);
      }
    }

    this.broadcastToRoom(roomId, {
      type: 'user_left',
      roomId,
      data: {
        userId,
        username: connection.username
      },
      timestamp: new Date().toISOString()
    }, userId);

    console.log(`User ${connection.username} left room ${roomId}`);
    return true;
  }

  broadcastToRoom(roomId: string, message: WSMessage, excludeUserId?: string): void {
    const roomUsers = this.roomConnections.get(roomId);
    if (!roomUsers) return;

    const messageStr = JSON.stringify(message);

    for (const userId of roomUsers) {
      if (excludeUserId && userId === excludeUserId) continue;
      
      const connection = this.connections.get(userId);
      if (connection && connection.ws.readyState === 1) {
        try {
          connection.ws.send(messageStr);
        } catch (error) {
          console.error(`Failed to send message to user ${userId}:`, error);
          this.removeConnection(userId);
        }
      }
    }
  }

  sendToUser(userId: string, message: WSMessage): boolean {
    const connection = this.connections.get(userId);
    if (!connection || connection.ws.readyState !== 1) {
      return false;
    }

    try {
      connection.ws.send(JSON.stringify(message));
      return true;
    } catch (error) {
      console.error(`Failed to send message to user ${userId}:`, error);
      this.removeConnection(userId);
      return false;
    }
  }

  getUserRooms(userId: string): string[] {
    const connection = this.connections.get(userId);
    return connection ? Array.from(connection.rooms) : [];
  }

  getRoomUsers(roomId: string): string[] {
    const roomUsers = this.roomConnections.get(roomId);
    return roomUsers ? Array.from(roomUsers) : [];
  }

  isUserOnline(userId: string): boolean {
    const connection = this.connections.get(userId);
    return connection !== undefined && connection.ws.readyState === 1;
  }

  getOnlineUsersCount(): number {
    return this.connections.size;
  }

  getRoomsCount(): number {
    return this.roomConnections.size;
  }

  authenticateConnection(token: string) {
    return wsAuthMiddleware.authenticate(token);
  }
}

export const wsManager = new ChatWebSocketManager();