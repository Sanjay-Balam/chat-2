import { Elysia, t } from 'elysia';
import searchService from '../services/SearchService';

export const searchRoutes = new Elysia({ prefix: '/api' })
  // POST /api/:database/search/:tableName - Advanced search with aggregation
  .post('/:database/searchresource/:tableName', async ({ params, body, query }) => {
    const { database, tableName } = params;
    const options = {
      page: query.page ? parseInt(query.page as string) : undefined,
      pageSize: query.pageSize ? parseInt(query.pageSize as string) : undefined
    };
    
    return await searchService.searchResource(database, tableName, body, options);
  }, {
    params: t.Object({
      database: t.String(),
      tableName: t.String()
    }),
    query: t.Optional(t.Object({
      page: t.Optional(t.String()),
      pageSize: t.Optional(t.String())
    })),
    body: t.Optional(t.Object({
      filter: t.Optional(t.Any()),
      sort: t.Optional(t.Any()),
      project: t.Optional(t.Any()),
      lookups: t.Optional(t.Array(t.Any())),
      unwind: t.Optional(t.Union([t.String(), t.Array(t.String())])),
      addFields: t.Optional(t.Any()),
      customStages: t.Optional(t.Array(t.Any()))
    }))
  })

  // GET /api/:database/resource/:tableName/:id - Get single resource
  .get('/:database/resource/:tableName/:id', async ({ params }) => {
    const { database, tableName, id } = params;
    return await searchService.getResource(database, tableName, { id });
  }, {
    params: t.Object({
      database: t.String(),
      tableName: t.String(),
      id: t.String()
    })
  })

  // POST /api/:database/create/:tableName - Create new resource
  .post('/:database/createresource/:tableName', async ({ params, body }) => {
    const { database, tableName } = params;
    return await searchService.createResource(database, tableName, body);
  }, {
    params: t.Object({
      database: t.String(),
      tableName: t.String()
    }),
    body: t.Any()
  })

  // PUT /api/:database/update/:tableName/:id - Update resource
  .put('/:database/updateresource/:tableName/:id', async ({ params, body }) => {
    const { database, tableName, id } = params;
    return await searchService.updateResource(database, tableName, { id }, body);
  }, {
    params: t.Object({
      database: t.String(),
      tableName: t.String(),
      id: t.String()
    }),
    body: t.Any()
  })

  // PATCH /api/:database/update/:tableName/:id - Update resource (partial)
  .patch('/:database/updateresource/:tableName/:id', async ({ params, body }) => {
    const { database, tableName, id } = params;
    return await searchService.updateResource(database, tableName, { id }, body);
  }, {
    params: t.Object({
      database: t.String(),
      tableName: t.String(),
      id: t.String()
    }),
    body: t.Any()
  })

  // DELETE /api/:database/delete/:tableName/:id - Delete resource
  .delete('/:database/deleteresource/:tableName/:id', async ({ params }) => {
    const { database, tableName, id } = params;
    return await searchService.deleteResource(database, tableName, { id });
  }, {
    params: t.Object({
      database: t.String(),
      tableName: t.String(),
      id: t.String()
    })
  })

  // POST /api/:database/aggregate/:tableName - Direct aggregation
  .post('/:database/directaggregation/:tableName', async ({ params, body }) => {
    const { database, tableName } = params;
    return await searchService.directAggregation(database, tableName, body);
  }, {
    params: t.Object({
      database: t.String(),
      tableName: t.String()
    }),
    body: t.Array(t.Any())
  })

  // GET /api/:database/messages/:roomId - Get messages with details (chat-specific)
  .get('/:database/messages/:roomId', async ({ params, query }) => {
    const { database, roomId } = params;
    const options = {
      page: query.page ? parseInt(query.page as string) : undefined,
      pageSize: query.pageSize ? parseInt(query.pageSize as string) : undefined
    };
    
    return await searchService.getMessagesWithDetails(database, roomId, options);
  }, {
    params: t.Object({
      database: t.String(),
      roomId: t.String()
    }),
    query: t.Optional(t.Object({
      page: t.Optional(t.String()),
      pageSize: t.Optional(t.String())
    }))
  })

  // GET /api/:database/user-rooms/:userId - Get user rooms with details (chat-specific)
  .get('/:database/user-rooms/:userId', async ({ params, query }) => {
    const { database, userId } = params;
    const options = {
      page: query.page ? parseInt(query.page as string) : undefined,
      pageSize: query.pageSize ? parseInt(query.pageSize as string) : undefined
    };
    
    return await searchService.getUserRoomsWithDetails(database, userId, options);
  }, {
    params: t.Object({
      database: t.String(),
      userId: t.String()
    }),
    query: t.Optional(t.Object({
      page: t.Optional(t.String()),
      pageSize: t.Optional(t.String())
    }))
  })

  // GET /api/:database/chat-analytics - Get chat analytics (chat-specific)
  .get('/:database/chat-analytics', async ({ params, query }) => {
    const { database } = params;
    
    let dateRange;
    if (query.startDate && query.endDate) {
      dateRange = {
        start: new Date(query.startDate as string),
        end: new Date(query.endDate as string)
      };
    }
    
    return await searchService.getChatAnalytics(database, dateRange);
  }, {
    params: t.Object({
      database: t.String()
    }),
    query: t.Optional(t.Object({
      startDate: t.Optional(t.String()),
      endDate: t.Optional(t.String())
    }))
  })

  // Advanced search examples for chat app:

  // POST /api/whatsapp-chat/search/Users - Search users
  // Body: { "filter": { "isOnline": true }, "sort": { "lastSeen": -1 } }

  // POST /api/whatsapp-chat/search/Rooms - Search rooms 
  // Body: { "filter": { "type": "group" }, "lookups": [{ "from": "Users", "localField": "participants", "foreignField": "_id", "as": "participantDetails" }] }

  // POST /api/whatsapp-chat/search/Messages - Search messages
  // Body: { "filter": { "roomId": "ROOM_ID", "messageType": "text" }, "sort": { "createdAt": -1 }, "page": 1, "pageSize": 50 }

  // POST /api/whatsapp-chat/aggregate/Messages - Custom aggregation
  // Body: [{ "$match": { "messageType": "image" } }, { "$group": { "_id": "$senderId", "imageCount": { "$sum": 1 } } }];