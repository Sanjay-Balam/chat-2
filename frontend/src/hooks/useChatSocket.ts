import { useEffect, useCallback, useRef, useState } from 'react';
import { Message } from '@/types/chat';

interface ChatMessage {
  type: 'message' | 'user_joined' | 'user_left' | 'typing' | 'message_read';
  data: any;
  timestamp: Date;
  roomId?: string;
  userId?: string;
}

interface SendMessageOptions {
  roomId: string;
  content: string;
  recipientId: string;
}

interface JoinRoomOptions {
  roomId: string;
  userId: string;
}

interface TypingOptions {
  roomId: string;
  userId: string;
  isTyping: boolean;
}

// Singleton WebSocket instance
let wsInstance: WebSocket | null = null;
let subscribers: ((message: ChatMessage) => void)[] = [];
let statusSubscribers: ((status: 'connecting' | 'connected' | 'disconnected') => void)[] = [];
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 5;
const RECONNECT_DELAY = 3000; // 3 seconds

// Helper to notify all status subscribers
const notifyStatusChange = (status: 'connecting' | 'connected' | 'disconnected') => {
  statusSubscribers.forEach(callback => callback(status));
};

const connectChatWebSocket = (fromReconnect: boolean = false) => {
  console.log('Connecting to Chat WebSocket');
  if (wsInstance?.readyState === WebSocket.OPEN) return;

  // Get auth token from localStorage
  let token;
  if (fromReconnect) {
    token = localStorage?.getItem("authTokenTemp") || "";
  } else {
    token = localStorage?.getItem("authToken") || "";
  }
  
  const user = localStorage?.getItem("authUser") || "";
  
  if (!token || !user) {
    console.warn('No auth token or user found, cannot connect to WebSocket');
    return;
  }

  // Use the specific WebSocket URL format: ws://localhost:3001/ws?token=...
  const wsUrl = "ws://localhost:3001";

  notifyStatusChange('connecting');
  wsInstance = new WebSocket(`${wsUrl}/ws?token=${encodeURIComponent(token)}`);

  wsInstance.onopen = () => {
    console.log('Chat WebSocket connection established');
    reconnectAttempts = 0; // Reset reconnect attempts on successful connection
    notifyStatusChange('connected');
  };

  wsInstance.onmessage = (event) => {
    console.log('Chat WebSocket raw message received:', event.data);
    try {
      const message = JSON.parse(event.data);
      console.log('Chat WebSocket parsed message:', message);
      
      // Convert timestamp string to Date object if needed
      if (message.timestamp && typeof message.timestamp === 'string') {
        message.timestamp = new Date(message.timestamp);
      }
      
      subscribers.forEach(callback => callback(message));
    } catch (error) {
      console.error('Error parsing WebSocket message:', error);
    }
  };

  if (!fromReconnect) {
    wsInstance.onclose = () => {
      console.log('Chat WebSocket connection closed');
      wsInstance = null;
      notifyStatusChange('disconnected');
      
      // Attempt to reconnect if we have an auth token
      const token = localStorage?.getItem("authToken");
      if (token && reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
        reconnectAttempts++;
        console.log(`Attempting to reconnect (${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})...`);
        setTimeout(() => connectChatWebSocket(false), RECONNECT_DELAY);
      }
    };
  }

  wsInstance.onerror = (error) => {
    console.error('Chat WebSocket error:', error);
    wsInstance = null;
    notifyStatusChange('disconnected');
  };
};

export const useChatSocket = () => {
  const [isConnected, setIsConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<ChatMessage | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected');

  useEffect(() => {
    // Subscribe to status changes
    const handleStatusChange = (status: 'connecting' | 'connected' | 'disconnected') => {
      setConnectionStatus(status);
      setIsConnected(status === 'connected');
    };
    
    statusSubscribers.push(handleStatusChange);

    // Subscribe to messages
    const handleMessage = (message: ChatMessage) => {
      setLastMessage(message);
    };
    
    subscribers.push(handleMessage);

    // Connect if not already connected
    if (!wsInstance) {
      console.log("Initializing Chat WebSocket connection");
      connectChatWebSocket(false);
    }

    return () => {
      // Unsubscribe when component unmounts
      subscribers = subscribers.filter(sub => sub !== handleMessage);
      statusSubscribers = statusSubscribers.filter(sub => sub !== handleStatusChange);
    };
  }, []);

  const sendMessage = useCallback(({ roomId, content, recipientId }: SendMessageOptions) => {
    if (!wsInstance || wsInstance.readyState !== WebSocket.OPEN) {
      console.error('Chat WebSocket is not connected', {
        wsInstance: !!wsInstance,
        readyState: wsInstance?.readyState
      });
      return false;
    }

    const message = {
      type: 'send_message',
      data: {
        roomId,
        content,
        recipientId,
        timestamp: new Date().toISOString()
      }
    };

    console.log('Sending chat message:', message);
    try {
      wsInstance.send(JSON.stringify(message));
      console.log('Chat message sent successfully');
      return true;
    } catch (error) {
      console.error('Error sending chat message:', error);
      return false;
    }
  }, []);

  const joinRoom = useCallback(({ roomId, userId }: JoinRoomOptions) => {
    if (!wsInstance || wsInstance.readyState !== WebSocket.OPEN) {
      console.error('Chat WebSocket is not connected');
      return false;
    }

    const message = {
      type: 'join_room',
      data: {
        roomId,
        userId
      }
    };

    console.log('Joining room:', message);
    try {
      wsInstance.send(JSON.stringify(message));
      return true;
    } catch (error) {
      console.error('Error joining room:', error);
      return false;
    }
  }, []);

  const leaveRoom = useCallback(({ roomId, userId }: JoinRoomOptions) => {
    if (!wsInstance || wsInstance.readyState !== WebSocket.OPEN) {
      console.error('Chat WebSocket is not connected');
      return false;
    }

    const message = {
      type: 'leave_room',
      data: {
        roomId,
        userId
      }
    };

    console.log('Leaving room:', message);
    try {
      wsInstance.send(JSON.stringify(message));
      return true;
    } catch (error) {
      console.error('Error leaving room:', error);
      return false;
    }
  }, []);

  const sendTyping = useCallback(({ roomId, userId, isTyping }: TypingOptions) => {
    if (!wsInstance || wsInstance.readyState !== WebSocket.OPEN) {
      console.error('Chat WebSocket is not connected');
      return false;
    }

    const message = {
      type: 'typing',
      data: {
        roomId,
        userId,
        isTyping
      }
    };

    try {
      wsInstance.send(JSON.stringify(message));
      return true;
    } catch (error) {
      console.error('Error sending typing status:', error);
      return false;
    }
  }, []);

  const markAsRead = useCallback(({ roomId, messageIds }: { roomId: string; messageIds: string[] }) => {
    if (!wsInstance || wsInstance.readyState !== WebSocket.OPEN) {
      console.error('Chat WebSocket is not connected');
      return false;
    }

    const message = {
      type: 'mark_as_read',
      data: {
        roomId,
        messageIds
      }
    };

    try {
      wsInstance.send(JSON.stringify(message));
      return true;
    } catch (error) {
      console.error('Error marking messages as read:', error);
      return false;
    }
  }, []);

  const forceReconnect = useCallback(() => {
    if (wsInstance) {
      wsInstance.close();
      wsInstance = null;
    }
    connectChatWebSocket(true);
    console.log("Force reconnecting Chat WebSocket");
  }, []);

  return {
    isConnected,
    connectionStatus,
    lastMessage,
    sendMessage,
    joinRoom,
    leaveRoom,
    sendTyping,
    markAsRead,
    forceReconnect
  };
};