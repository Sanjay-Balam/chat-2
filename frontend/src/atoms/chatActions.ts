import { atom } from 'jotai';
import { chatsAtom, messagesAtom, activeChatIdAtom } from './chatAtoms';
import { authTokenAtom, authUserAtom } from './authAtoms';
import { Chat, Message, User } from '@/types/chat';
import { chatApi } from '@/utils/api';

// Loading states
export const chatsLoadingAtom = atom<boolean>(false);
export const usersLoadingAtom = atom<boolean>(false);

// Action to load user's chats from backend
export const loadChatsAtom = atom(
  null,
  async (get, set) => {
    const token = get(authTokenAtom);
    if (!token) return;

    set(chatsLoadingAtom, true);
    try {
      const result = await chatApi.getRooms();

      if (result.status === 'success' && result.data) {
        // Transform backend room data to frontend chat format
        const chats: Chat[] = result.data?.map((room: any) => ({
          id: room.id || room._id,
          participant: {
            id: room.participants?.[0]?.id || room.participants?.[0]?._id || 'unknown',
            name: room.participants?.[0]?.username || room.name || 'Unknown User',
            avatar: room.participants?.[0]?.avatar || '',
            isOnline: room.participants?.[0]?.isOnline || false
          },
          lastMessage: room.lastMessage ? {
            id: room.lastMessage.id || room.lastMessage._id,
            senderId: room.lastMessage.senderId,
            content: room.lastMessage.content,
            timestamp: new Date(room.lastMessage.createdAt || room.lastMessage.timestamp),
            isRead: room.lastMessage.isRead || false,
            isSent: true
          } : undefined,
          unreadCount: room.unreadCount || 0,
          lastActivity: new Date(room.lastActivity || room.updatedAt || Date.now())
        })) || [];

        set(chatsAtom, chats);
        
        // Set active chat to first chat if none selected
        const currentActiveChat = get(activeChatIdAtom);
        if (!currentActiveChat && chats.length > 0) {
          set(activeChatIdAtom, chats[0].id);
        }
      }
    } catch (error) {
      console.error('Failed to load chats:', error);
    } finally {
      set(chatsLoadingAtom, false);
    }
  }
);

// Action to load messages for a specific chat/room
export const loadMessagesAtom = atom(
  null,
  async (get, set, roomId: string) => {
    const token = get(authTokenAtom);
    if (!token) return;

    try {
      const result = await chatApi.getRoomMessages(roomId);

      if (result.status === 'success' && result.data) {
        // Transform backend message data to frontend format
        const messages: Message[] = result.data?.map((msg: any) => ({
          id: msg.id || msg._id,
          senderId: msg.senderId,
          content: msg.content,
          timestamp: new Date(msg.createdAt || msg.timestamp),
          isRead: msg.isRead || false,
          isSent: true
        })) || [];

        // Update messages atom
        const currentMessages = get(messagesAtom);
        set(messagesAtom, {
          ...currentMessages,
          [roomId]: messages
        });
      }
    } catch (error) {
      console.error(`Failed to load messages for room ${roomId}:`, error);
    }
  }
);

// Action to search and add users (for creating new chats)
export const searchUsersAtom = atom(
  null,
  async (get, set, query: string) => {
    const token = get(authTokenAtom);
    if (!token || !query.trim()) return [];

    set(usersLoadingAtom, true);
    try {
      const result = await chatApi.searchUsers(query);

      if (result.status === 'success' && result.data) {
        return result.data?.map((user: any) => ({
          id: user.id || user._id,
          name: user.username,
          avatar: user.avatar || '',
          isOnline: user.isOnline || false
        })) || [];
      }
    } catch (error) {
      console.error('Failed to search users:', error);
    } finally {
      set(usersLoadingAtom, false);
    }
    
    return [];
  }
);

// Action to create a new chat room
export const createChatAtom = atom(
  null,
  async (get, set, participantId: string) => {
    const token = get(authTokenAtom);
    if (!token) return null;

    try {
      const result = await chatApi.createRoom([participantId]);

      if (result.status === 'success' && result.data) {
        // Reload chats to include the new room
        const loadChats = set(loadChatsAtom);
        await loadChats;
        
        return result.data?.id || result.data?._id;
      }
    } catch (error) {
      console.error('Failed to create chat:', error);
    }
    
    return null;
  }
);