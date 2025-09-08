import { Elysia, t } from 'elysia';
import { wsManager } from '@/utils/websocket-manager';
import { WSMessage } from '@/types';
import { MessageController } from '@/controllers/message-controller';
import { RoomController } from '@/controllers/room-controller';

export const websocketRoute = new Elysia()
  .ws('/ws', {
    query: t.Object({
      token: t.String()
    }),
    
    async open(ws) {
      try {
        const token = ws.data.query.token;
        const user = wsManager.authenticateConnection(token);
        
        wsManager.addConnection(ws, user.userId, user.username);
        
        const userRooms = await RoomController.getUserRooms(user.userId);
        
        for (const room of userRooms) {
          wsManager.joinRoom(user.userId, room._id!.toString());
        }
        
        ws.send(JSON.stringify({
          type: 'connection_established',
          data: {
            userId: user.userId,
            username: user.username,
            rooms: userRooms.map(r => ({
              id: r._id!.toString(),
              name: r.name,
              type: r.type
            }))
          },
          timestamp: new Date().toISOString()
        } as WSMessage));

      } catch (error) {
        console.error('WebSocket authentication failed:', error);
        ws.send(JSON.stringify({
          type: 'error',
          data: { 
            error: 'Authentication failed',
            details: error instanceof Error ? error.message : 'Unknown error'
          },
          timestamp: new Date().toISOString()
        } as WSMessage));
        ws.close();
      }
    },

    async message(ws, message) {
      try {
        const wsMessage: WSMessage = JSON.parse(message.toString());
        
        // Get userId from the authenticated token in the ws data
        const token = ws.data.query.token;
        const user = wsManager.authenticateConnection(token);
        const connection = wsManager.connections.get(user.userId);
        
        if (!connection) {
          ws.send(JSON.stringify({
            type: 'error',
            data: { error: 'Connection not found' },
            timestamp: new Date().toISOString()
          } as WSMessage));
          return;
        }

        await handleWebSocketMessage(connection.userId, wsMessage);
        
      } catch (error) {
        console.error('WebSocket message handling error:', error);
        ws.send(JSON.stringify({
          type: 'error',
          data: { 
            error: 'Message processing failed',
            details: error instanceof Error ? error.message : 'Unknown error'
          },
          timestamp: new Date().toISOString()
        } as WSMessage));
      }
    },

    close(ws) {
      try {
        const token = ws.data.query.token;
        const user = wsManager.authenticateConnection(token);
        wsManager.removeConnection(user.userId);
      } catch (error) {
        console.error('Error during WebSocket close:', error);
      }
    },

    error(ws, error) {
      console.error('WebSocket error:', error);
      try {
        const token = ws.data.query.token;
        const user = wsManager.authenticateConnection(token);
        wsManager.removeConnection(user.userId);
      } catch (authError) {
        console.error('Error during WebSocket error handling:', authError);
      }
    }
  });

async function handleWebSocketMessage(userId: string, wsMessage: WSMessage): Promise<void> {
  const { type, roomId, data } = wsMessage;

  switch (type) {
    case 'message':
      if (!roomId || !data?.content) {
        throw new Error('Invalid message data');
      }
      
      const message = await MessageController.createMessage({
        roomId,
        senderId: userId,
        content: data.content,
        messageType: data.messageType || 'text',
        replyTo: data.replyTo
      });

      wsManager.broadcastToRoom(roomId, {
        type: 'message',
        roomId,
        data: {
          ...message,
          _id: message._id?.toString(),
          senderId: message.senderId.toString(),
          roomId: message.roomId.toString(),
          replyTo: message.replyTo?.toString()
        },
        timestamp: new Date().toISOString()
      });
      break;

    case 'typing':
      if (!roomId) {
        throw new Error('Room ID required for typing indicator');
      }
      
      wsManager.broadcastToRoom(roomId, {
        type: 'typing',
        roomId,
        data: { userId },
        timestamp: new Date().toISOString()
      }, userId);
      break;

    case 'stop_typing':
      if (!roomId) {
        throw new Error('Room ID required for stop typing indicator');
      }
      
      wsManager.broadcastToRoom(roomId, {
        type: 'stop_typing',
        roomId,
        data: { userId },
        timestamp: new Date().toISOString()
      }, userId);
      break;

    case 'message_read':
      if (!roomId || !data?.messageId) {
        throw new Error('Invalid message read data');
      }

      await MessageController.markAsRead(data.messageId, userId);
      
      wsManager.broadcastToRoom(roomId, {
        type: 'message_read',
        roomId,
        data: {
          messageId: data.messageId,
          userId
        },
        timestamp: new Date().toISOString()
      }, userId);
      break;

    default:
      throw new Error(`Unknown message type: ${type}`);
  }
}