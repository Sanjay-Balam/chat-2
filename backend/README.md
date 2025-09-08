# WhatsApp-Style Real-Time Chat Application

A production-ready real-time chat application built with Elysia, WebSockets, and MongoDB. Features include real-time messaging, room-based chat, JWT authentication, and automatic reconnection.

## 🚀 Features

- **Real-time messaging** using Elysia's native WebSocket support
- **Room-based chat** (direct messages and group chats)
- **JWT authentication** with middleware protection
- **MongoDB persistence** with optimized indexes
- **Automatic reconnection** for clients
- **TypeScript** with strict typing throughout
- **Message history** with pagination
- **User presence** tracking (online/offline status)
- **Message read receipts** and delivery status
- **Error handling** and graceful disconnections

## 📋 Prerequisites

- [Bun](https://bun.sh/) (recommended) or Node.js 18+
- MongoDB 4.4+
- TypeScript knowledge

## 🛠 Installation & Setup

1. **Clone and install dependencies:**
   ```bash
   bun install
   # or npm install
   ```

2. **Set up environment variables:**
   ```bash
   cp .env.example .env
   ```
   
   Edit `.env` with your configuration:
   ```env
   MONGODB_URI=mongodb://localhost:27017/whatsapp-chat
   JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
   PORT=3000
   NODE_ENV=development
   ```

3. **Start MongoDB:**
   ```bash
   # Using Docker
   docker run -d -p 27017:27017 --name mongodb mongo:latest
   
   # Or use your local MongoDB installation
   mongod
   ```

4. **Start the development server:**
   ```bash
   bun run dev
   # or npm run dev
   ```

The server will start on `http://localhost:3000` with WebSocket at `ws://localhost:3000/ws`

## 📡 API Endpoints

### Authentication
- `POST /auth/register` - Register a new user
- `POST /auth/login` - Login user

### Users
- `GET /users/me` - Get current user profile
- `GET /users/search?q=query` - Search users
- `PUT /users/profile` - Update user profile
- `GET /users/:userId` - Get user by ID

### Rooms
- `GET /rooms` - Get user's rooms
- `POST /rooms` - Create new room
- `GET /rooms/:roomId` - Get room details
- `GET /rooms/:roomId/messages` - Get room messages (paginated)
- `POST /rooms/:roomId/participants` - Add participant (group admin only)
- `DELETE /rooms/:roomId/participants/:userId` - Remove participant

### Health & Status
- `GET /health` - Server health check
- `GET /` - API information

## 🌐 WebSocket Usage

### Connection
Connect to `ws://localhost:3000/ws?token=<your-jwt-token>`

### Message Types

**Send a message:**
```json
{
  "type": "message",
  "roomId": "room-id",
  "data": {
    "content": "Hello world!",
    "messageType": "text",
    "replyTo": "optional-message-id"
  }
}
```

**Typing indicators:**
```json
{
  "type": "typing",
  "roomId": "room-id"
}
```

**Mark message as read:**
```json
{
  "type": "message_read",
  "roomId": "room-id",
  "data": {
    "messageId": "message-id"
  }
}
```

### Received Events
- `connection_established` - Successfully connected
- `message` - New message received
- `typing` / `stop_typing` - Typing indicators
- `user_joined` / `user_left` - Room presence updates
- `message_read` - Message read confirmation
- `error` - Error messages

## 💻 Client-Side Example

```javascript
// Download the reconnection client
// GET http://localhost:3000/client-reconnection.js

const client = new ChatClientReconnection('ws://localhost:3000/ws', 'your-jwt-token');

// Event handlers
client.onConnect = (ws) => {
  console.log('Connected to chat!');
};

client.onMessage = (message) => {
  console.log('New message:', message);
  
  switch (message.type) {
    case 'message':
      displayMessage(message.data);
      break;
    case 'typing':
      showTypingIndicator(message.data.userId);
      break;
    case 'user_joined':
      updateUserList(message.data.userId, 'joined');
      break;
  }
};

client.onDisconnect = (event) => {
  console.log('Disconnected, will attempt reconnection...');
};

// Connect
client.connect();

// Send a message
client.send({
  type: 'message',
  roomId: 'your-room-id',
  data: {
    content: 'Hello everyone!',
    messageType: 'text'
  }
});
```

## 🗂 Project Structure

```
src/
├── app.ts                 # Main application entry point
├── controllers/           # Business logic controllers
│   ├── message-controller.ts
│   ├── room-controller.ts
│   └── user-controller.ts
├── middleware/           # Authentication & validation
│   └── auth.ts
├── models/              # MongoDB models (via controllers)
├── routes/              # API route definitions
│   ├── auth.ts
│   ├── rooms.ts
│   ├── users.ts
│   └── websocket.ts
├── types/               # TypeScript interfaces
│   └── index.ts
└── utils/               # Utility functions
    ├── database.ts      # MongoDB connection
    ├── error-handler.ts # Error handling
    ├── jwt.ts          # JWT utilities
    ├── reconnection.ts # Reconnection logic
    └── websocket-manager.ts # WebSocket management
```

## 🔐 Security Features

- **JWT Authentication** with proper middleware
- **Input validation** using Elysia's schema system
- **CORS configuration** for cross-origin requests
- **Environment-based secrets** (never hardcode sensitive data)
- **Graceful error handling** without exposing internals
- **Connection cleanup** on server shutdown

## 📊 Database Schema

### Users Collection
```javascript
{
  _id: ObjectId,
  username: String,
  email: String,
  password: String, // bcrypt hashed
  avatar: String,
  isOnline: Boolean,
  lastSeen: Date,
  createdAt: Date,
  updatedAt: Date
}
```

### Rooms Collection
```javascript
{
  _id: ObjectId,
  name: String, // optional for direct messages
  type: "direct" | "group",
  participants: [ObjectId],
  adminIds: [ObjectId],
  lastMessage: ObjectId,
  lastActivity: Date,
  createdBy: ObjectId,
  createdAt: Date,
  updatedAt: Date
}
```

### Messages Collection
```javascript
{
  _id: ObjectId,
  roomId: ObjectId,
  senderId: ObjectId,
  content: String,
  messageType: "text" | "image" | "file" | "voice",
  replyTo: ObjectId, // optional
  isEdited: Boolean,
  editedAt: Date,
  deliveredTo: [ObjectId],
  readBy: [{ userId: ObjectId, readAt: Date }],
  createdAt: Date,
  updatedAt: Date
}
```

## 🚦 Scripts

- `bun run dev` - Development server with hot reload
- `bun run build` - Build for production
- `bun run start` - Start production server
- `bun run type-check` - TypeScript type checking

## 🔧 Production Deployment

1. **Set production environment variables**
2. **Configure MongoDB connection string**
3. **Set up proper CORS origins**
4. **Use a process manager like PM2**
5. **Set up reverse proxy (nginx)**
6. **Configure SSL certificates**

Example PM2 ecosystem file:
```javascript
module.exports = {
  apps: [{
    name: 'whatsapp-chat',
    script: 'dist/app.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    }
  }]
}
```

## 🐛 Troubleshooting

**MongoDB Connection Issues:**
- Ensure MongoDB is running
- Check connection string in `.env`
- Verify network connectivity

**WebSocket Connection Issues:**
- Check JWT token validity
- Ensure proper CORS configuration
- Verify WebSocket URL format

**Authentication Failures:**
- Check JWT secret configuration
- Verify token expiration
- Ensure proper Authorization header format

## 📈 Performance Considerations

- Database indexes are created automatically
- WebSocket connections are cleaned up properly
- Messages are paginated to prevent memory issues
- Reconnection uses exponential backoff
- Error handling prevents server crashes

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch
3. Commit your changes
4. Push to the branch
5. Create a Pull Request

## 📄 License

This project is licensed under the MIT License.