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
    
    async open(ws: any) {
      try {
        const token = ws.data.query.token;
        const user = wsManager.authenticateConnection(token);
        
        wsManager.addConnection(ws, user.userId, user.username);
        
        const userRooms = await RoomController.getUserRooms(user.userId);
        
        for (const room of userRooms) {
          const roomId = room.id || room._id?.toString();
          if (roomId) {
            wsManager.joinRoom(user.userId, roomId);
          }
        }
        
        ws.send(JSON.stringify({
          type: 'connection_established',
          data: {
            userId: user.userId,
            username: user.username,
            rooms: userRooms.map(r => ({
              id: r.id || r._id?.toString(),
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

    async message(ws: any, message: unknown) {
      try {
        const wsMessage: WSMessage = JSON.parse((message as any).toString());
        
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

    close(ws: any) {
      try {
        const token = ws.data.query.token;
        const user = wsManager.authenticateConnection(token);
        wsManager.removeConnection(user.userId);
      } catch (error) {
        console.error('Error during WebSocket close:', error);
      }
    },

    error({ error }: { error: any }) {
      console.error('WebSocket error:', error);
      // Since we don't have access to ws in this signature, 
      // we'll handle cleanup in the close event instead
    }
  });

async function handleWebSocketMessage(userId: string, wsMessage: WSMessage): Promise<void> {
  const { type, roomId: messageRoomId, data } = wsMessage;

  switch (type) {
    case 'message':
      if (!messageRoomId || !data?.content) {
        throw new Error('Invalid message data');
      }
      
      const message = await MessageController.createMessage({
        roomId: messageRoomId,
        senderId: userId,
        content: data.content,
        messageType: data.messageType || 'text',
        replyTo: data.replyTo
      });

      wsManager.broadcastToRoom(messageRoomId, {
        type: 'message',
        roomId: messageRoomId,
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

    case 'direct_message':
      if (!data?.targetUserId || !data?.content) {
        throw new Error('Invalid direct message data - targetUserId and content required');
      }
      
      // Declare variables at the top
      let directRoom: any;
      let roomData: any;
      let roomId: string = '';
      
      // Auto-create or find existing direct room
      directRoom = await RoomController.findExistingDirectRoom([userId, data.targetUserId]);
      
      if (!directRoom) {
        // Create new direct room
        roomData = await RoomController.createRoom({
          type: 'direct',
          participantIds: [userId, data.targetUserId],
          createdBy: userId
        });
        
        roomId = roomData.id;
        
        // Auto-join both users to the new room
        wsManager.joinRoom(userId, roomId);
        wsManager.joinRoom(data.targetUserId, roomId);
        
        // Notify both users about the new room
        const roomNotification: WSMessage = {
          type: 'room_created',
          roomId: roomId,
          data: roomData,
          timestamp: new Date().toISOString()
        };
        
        wsManager.sendToUser(userId, roomNotification);
        wsManager.sendToUser(data.targetUserId, roomNotification);
      } else {
        // Use existing room - convert Mongoose doc to JSON
        roomData = directRoom.toJSON ? directRoom.toJSON() : directRoom;
        roomId = roomData.id || directRoom._id.toString();
      }
      
      // Send the message to the direct room
      const directMessage = await MessageController.createMessage({
        roomId: roomId,
        senderId: userId,
        content: data.content,
        messageType: data.messageType || 'text',
        replyTo: data.replyTo
      });

      wsManager.broadcastToRoom(roomId, {
        type: 'message',
        roomId: roomId,
        data: {
          ...directMessage,
          _id: directMessage._id?.toString(),
          senderId: directMessage.senderId.toString(),
          roomId: directMessage.roomId.toString(),
          replyTo: directMessage.replyTo?.toString()
        },
        timestamp: new Date().toISOString()
      });
      break;

    case 'typing':
      if (!messageRoomId) {
        throw new Error('Room ID required for typing indicator');
      }
      
      wsManager.broadcastToRoom(messageRoomId, {
        type: 'typing',
        roomId: messageRoomId,
        data: { userId },
        timestamp: new Date().toISOString()
      }, userId);
      break;

    case 'stop_typing':
      if (!messageRoomId) {
        throw new Error('Room ID required for stop typing indicator');
      }
      
      wsManager.broadcastToRoom(messageRoomId, {
        type: 'stop_typing',
        roomId: messageRoomId,
        data: { userId },
        timestamp: new Date().toISOString()
      }, userId);
      break;

    case 'message_read':
      if (!messageRoomId || !data?.messageId) {
        throw new Error('Invalid message read data');
      }

      await MessageController.markAsRead(data.messageId, userId);
      
      wsManager.broadcastToRoom(messageRoomId, {
        type: 'message_read',
        roomId: messageRoomId,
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