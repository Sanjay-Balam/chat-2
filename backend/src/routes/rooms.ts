import { Elysia, t } from 'elysia';
import { authMiddleware } from '@/middleware/auth';
import { RoomController } from '@/controllers/room-controller';
import { MessageController } from '@/controllers/message-controller';
import { ApiResponse, PaginatedResponse } from '@/types';

export const roomRoutes = new Elysia({ prefix: '/rooms' })
  .use(authMiddleware)
  
  .get('/', async ({ user }) => {
    try {
      const rooms = await RoomController.getUserRooms(user!.userId);

      return {
        success: true,
        data: rooms
      } as ApiResponse;
      
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch rooms'
      } as ApiResponse;
    }
  })
  
  .post('/', async ({ body, user, set }) => {
    try {
      if (!body.participantIds.includes(user!.userId)) {
        body.participantIds.push(user!.userId);
      }

      const room = await RoomController.createRoom({
        ...body,
        createdBy: user!.userId
      });

      return {
        success: true,
        data: room,
        message: 'Room created successfully'
      } as ApiResponse;
      
    } catch (error) {
      set.status = 400;
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create room'
      } as ApiResponse;
    }
  }, {
    body: t.Object({
      name: t.Optional(t.String()),
      type: t.Union([t.Literal('direct'), t.Literal('group')]),
      participantIds: t.Array(t.String())
    })
  })
  
  .get('/:roomId', async ({ params, user, set }) => {
    try {
      const isUserInRoom = await RoomController.isUserInRoom(params.roomId, user!.userId);
      if (!isUserInRoom) {
        set.status = 403;
        return {
          success: false,
          error: 'Access denied: You are not a member of this room'
        } as ApiResponse;
      }

      const room = await RoomController.getRoomById(params.roomId);
      
      if (!room) {
        set.status = 404;
        return {
          success: false,
          error: 'Room not found'
        } as ApiResponse;
      }

      return {
        success: true,
        data: room
      } as ApiResponse;
      
    } catch (error) {
      set.status = 500;
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch room'
      } as ApiResponse;
    }
  }, {
    params: t.Object({
      roomId: t.String()
    })
  })
  
  .get('/:roomId/messages', async ({ params, query, user, set }) => {
    try {
      const isUserInRoom = await RoomController.isUserInRoom(params.roomId, user!.userId);
      if (!isUserInRoom) {
        set.status = 403;
        return {
          success: false,
          error: 'Access denied: You are not a member of this room'
        } as ApiResponse;
      }

      const result = await MessageController.getMessages(
        params.roomId,
        query.page || 1,
        query.limit || 50
      );

      return {
        success: true,
        data: result.messages,
        pagination: {
          page: result.page,
          limit: query.limit || 50,
          total: result.total,
          pages: result.pages
        }
      } as PaginatedResponse<any>;
      
    } catch (error) {
      set.status = 500;
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch messages'
      } as ApiResponse;
    }
  }, {
    params: t.Object({
      roomId: t.String()
    }),
    query: t.Object({
      page: t.Optional(t.Numeric()),
      limit: t.Optional(t.Numeric())
    })
  })
  
  .post('/:roomId/participants', async ({ params, body, user, set }) => {
    try {
      const success = await RoomController.addParticipant(
        params.roomId,
        body.userId,
        user!.userId
      );

      if (!success) {
        set.status = 400;
        return {
          success: false,
          error: 'Failed to add participant'
        } as ApiResponse;
      }

      return {
        success: true,
        message: 'Participant added successfully'
      } as ApiResponse;
      
    } catch (error) {
      set.status = 400;
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to add participant'
      } as ApiResponse;
    }
  }, {
    params: t.Object({
      roomId: t.String()
    }),
    body: t.Object({
      userId: t.String()
    })
  })
  
  .delete('/:roomId/participants/:userId', async ({ params, user, set }) => {
    try {
      const success = await RoomController.removeParticipant(
        params.roomId,
        params.userId,
        user!.userId
      );

      if (!success) {
        set.status = 400;
        return {
          success: false,
          error: 'Failed to remove participant'
        } as ApiResponse;
      }

      return {
        success: true,
        message: 'Participant removed successfully'
      } as ApiResponse;
      
    } catch (error) {
      set.status = 400;
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to remove participant'
      } as ApiResponse;
    }
  }, {
    params: t.Object({
      roomId: t.String(),
      userId: t.String()
    })
  })
  
  .put('/:roomId/name', async ({ params, body, user, set }) => {
    try {
      const success = await RoomController.updateRoomName(
        params.roomId,
        body.name,
        user!.userId
      );

      if (!success) {
        set.status = 400;
        return {
          success: false,
          error: 'Failed to update room name'
        } as ApiResponse;
      }

      return {
        success: true,
        message: 'Room name updated successfully'
      } as ApiResponse;
      
    } catch (error) {
      set.status = 400;
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update room name'
      } as ApiResponse;
    }
  }, {
    params: t.Object({
      roomId: t.String()
    }),
    body: t.Object({
      name: t.String()
    })
  });