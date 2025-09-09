import { Elysia } from 'elysia';
import { cors } from '@elysiajs/cors';
import { mongooseDb } from '@/utils/mongoose';
import { wsManager } from '@/utils/websocket-manager';
import { UserController } from '@/controllers/user-controller';
import { errorHandler } from '@/utils/error-handler';

import { authRoutes } from '@/routes/auth';
import { userRoutes } from '@/routes/users';
import { roomRoutes } from '@/routes/rooms';
import { websocketRoute } from '@/routes/websocket';
import { searchRoutes } from '@/routes/search';

const PORT = process.env.PORT || 3001;
console.log("PORT is asfkjasdf a:",PORT);
const NODE_ENV = process.env.NODE_ENV || 'development';

const app = new Elysia()
  .use(errorHandler)
  
  .use(cors({
    origin: NODE_ENV === 'development' 
      ? ['http://localhost:3001', 'http://localhost:3002', 'http://localhost:5173', 'http://127.0.0.1:5173']
      : process.env.ALLOWED_ORIGINS?.split(',') || ['https://yourdomain.com'],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true
  }))

  .onStart(async () => {
    try {
      await mongooseDb.connect();
      console.log('✅ Database connected successfully');
      console.log(`🚀 Server starting on port ${PORT}`);
      console.log(`📡 WebSocket endpoint: ws://localhost:${PORT}/ws`);
      console.log(`🌐 Environment: ${NODE_ENV}`);
    } catch (error) {
      console.error('❌ Failed to connect to database:', error);
      process.exit(1);
    }
  })

  .onStop(async () => {
    try {
      await mongooseDb.disconnect();
      console.log('✅ Database disconnected');
      console.log('👋 Server stopped');
    } catch (error) {
      console.error('❌ Error during shutdown:', error);
    }
  })

  .get('/', () => ({
    success: true,
    message: 'WhatsApp-style Chat API',
    version: '1.0.0',
    endpoints: {
      auth: '/auth',
      users: '/users',
      rooms: '/rooms',
      websocket: '/ws',
      search: '/api'
    },
    documentation: {
      websocket: 'Connect with: ws://localhost:3000/ws?token=<your-jwt-token>',
      reconnection: 'Use /client-reconnection.js for client-side reconnection logic'
    }
  }))

  .get('/health', async () => {
    try {
      const isDbConnected = await mongooseDb.ping();
      
      return {
        success: true,
        status: 'healthy',
        timestamp: new Date().toISOString(),
        services: {
          database: isDbConnected ? 'connected' : 'disconnected',
          websocket: 'active'
        },
        stats: {
          onlineUsers: wsManager.getOnlineUsersCount(),
          activeRooms: wsManager.getRoomsCount()
        }
      };
    } catch (error) {
      return {
        success: false,
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  })


  .use(authRoutes)
  .use(userRoutes)
  .use(roomRoutes)
  .use(websocketRoute)
  .use(searchRoutes)

  .onError(({ error }) => {
    console.error('Unhandled application error:', error);
    return {
      success: false,
      error: NODE_ENV === 'production' 
        ? 'Internal server error' 
        : error.message
    };
  });

process.on('SIGINT', async () => {
  console.log('\n🔄 Graceful shutdown initiated...');
  
  try {
    for (const [userId] of wsManager.connections) {
      await UserController.updateUserStatus(userId, false);
      wsManager.removeConnection(userId);
    }
    
    await mongooseDb.disconnect();
    console.log('✅ Cleanup completed');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during cleanup:', error);
    process.exit(1);
  }
});

process.on('SIGTERM', async () => {
  console.log('\n🔄 SIGTERM received, shutting down gracefully...');
  
  try {
    for (const [userId] of wsManager.connections) {
      await UserController.updateUserStatus(userId, false);
      wsManager.removeConnection(userId);
    }
    
    await mongooseDb.disconnect();
    console.log('✅ Cleanup completed');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during cleanup:', error);
    process.exit(1);
  }
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

app.listen(PORT, () => {
  console.log(`
🎉 WhatsApp-style Chat Server is running!
📍 URL: http://localhost:${PORT}
📡 WebSocket: ws://localhost:${PORT}/ws
📚 Health: http://localhost:${PORT}/health

📋 API Endpoints:
   • POST /auth/register - User registration
   • POST /auth/login - User login
   • GET /users/me - Get current user
   • GET /users/search - Search users
   • GET /rooms - Get user rooms
   • POST /rooms - Create room
   • GET /rooms/:id/messages - Get room messages
   • WebSocket /ws?token=<jwt> - Real-time chat
   
🔍 Dynamic Search API:
   • POST /api/:db/search/:table - Advanced search
   • GET /api/:db/resource/:table/:id - Get resource
   • POST /api/:db/create/:table - Create resource
   • PUT /api/:db/update/:table/:id - Update resource
   • DELETE /api/:db/delete/:table/:id - Delete resource
   • POST /api/:db/aggregate/:table - Custom aggregation

🔗 Get client reconnection script: http://localhost:${PORT}/client-reconnection.js
  `);
});

export default app;