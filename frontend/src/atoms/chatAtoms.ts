import { atom } from 'jotai';
import { User, Chat, Message } from '@/types/chat';
import { authUserAtom } from './authAtoms';

// Current user atom derived from auth user
export const currentUserAtom = atom<User>((get) => {
  const authUser = get(authUserAtom);
  
  if (authUser) {
    return {
      id: authUser.userId,
      name: authUser.username,
      avatar: '',
      isOnline: true
    };
  }
  
  // Fallback user
  return {
    id: 'me',
    name: 'Me', 
    avatar: '',
    isOnline: true
  };
});

// Chats list atom - starts empty, populated from backend
export const chatsAtom = atom<Chat[]>([]);

// Active chat ID atom - starts empty
export const activeChatIdAtom = atom<string>('');

// Messages atom - organized by chat ID, starts empty
export const messagesAtom = atom<Record<string, Message[]>>({});

// Sidebar open state atom
export const sidebarOpenAtom = atom<boolean>(false);

// Derived atoms
export const activeChatAtom = atom((get) => {
  const chats = get(chatsAtom);
  const activeChatId = get(activeChatIdAtom);
  return chats.find(chat => chat.id === activeChatId);
});

export const activeMessagesAtom = atom((get) => {
  const messages = get(messagesAtom);
  const activeChatId = get(activeChatIdAtom);
  return messages[activeChatId] || [];
});