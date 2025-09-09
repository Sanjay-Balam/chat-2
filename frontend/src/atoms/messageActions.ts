import { atom } from 'jotai';
import { messagesAtom, chatsAtom, currentUserAtom } from './chatAtoms';
import { Message } from '@/types/chat';

// Action to send a message
export const sendMessageAtom = atom(
  null,
  (get, set, { chatId, content, sendViaSocket }: { chatId: string; content: string; sendViaSocket?: (message: any) => void }) => {
    const currentUser = get(currentUserAtom);
    const messages = get(messagesAtom);
    const chats = get(chatsAtom);
    
    // Create new message
    const newMessage: Message = {
      id: Date.now().toString(),
      senderId: currentUser.id,
      content,
      timestamp: new Date(),
      isRead: false,
      isSent: false // Will be set to true when socket confirms
    };
    
    // Update messages optimistically
    const updatedMessages = {
      ...messages,
      [chatId]: [...(messages[chatId] || []), newMessage]
    };
    set(messagesAtom, updatedMessages);
    
    // Update chat's last message
    const updatedChats = chats.map(chat => {
      if (chat.id === chatId) {
        return {
          ...chat,
          lastMessage: newMessage,
          lastActivity: new Date()
        };
      }
      return chat;
    });
    set(chatsAtom, updatedChats);

    // Send via WebSocket if available
    if (sendViaSocket) {
      const chat = chats.find(c => c.id === chatId);
      sendViaSocket({
        roomId: chatId,
        content,
        recipientId: chat?.participant.id || ''
      });
    }
  }
);

// Action to receive a message from WebSocket
export const receiveMessageAtom = atom(
  null,
  (get, set, { chatId, message }: { chatId: string; message: Message }) => {
    const messages = get(messagesAtom);
    const chats = get(chatsAtom);
    
    // Update messages
    const updatedMessages = {
      ...messages,
      [chatId]: [...(messages[chatId] || []), message]
    };
    set(messagesAtom, updatedMessages);
    
    // Update chat's last message and unread count
    const updatedChats = chats.map(chat => {
      if (chat.id === chatId) {
        return {
          ...chat,
          lastMessage: message,
          lastActivity: new Date(),
          unreadCount: chat.unreadCount + 1
        };
      }
      return chat;
    });
    set(chatsAtom, updatedChats);
  }
);

// Action to update message status (sent/delivered/read)
export const updateMessageStatusAtom = atom(
  null,
  (get, set, { messageId, chatId, status }: { messageId: string; chatId: string; status: 'sent' | 'delivered' | 'read' }) => {
    const messages = get(messagesAtom);
    
    const updatedMessages = {
      ...messages,
      [chatId]: messages[chatId]?.map(message => 
        message.id === messageId 
          ? { 
              ...message, 
              isSent: status === 'sent' || status === 'delivered' || status === 'read',
              isRead: status === 'read'
            }
          : message
      ) || []
    };
    set(messagesAtom, updatedMessages);
  }
);

// Action to mark messages as read
export const markAsReadAtom = atom(
  null,
  (get, set, chatId: string) => {
    const messages = get(messagesAtom);
    const chats = get(chatsAtom);
    const currentUser = get(currentUserAtom);
    
    // Mark messages as read
    const updatedMessages = {
      ...messages,
      [chatId]: messages[chatId]?.map(message => 
        message.senderId !== currentUser.id 
          ? { ...message, isRead: true }
          : message
      ) || []
    };
    set(messagesAtom, updatedMessages);
    
    // Reset unread count
    const updatedChats = chats.map(chat => {
      if (chat.id === chatId) {
        return {
          ...chat,
          unreadCount: 0
        };
      }
      return chat;
    });
    set(chatsAtom, updatedChats);
  }
);