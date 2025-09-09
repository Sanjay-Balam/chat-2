'use client';

import { useAtom, useAtomValue, useSetAtom } from 'jotai';
import { 
  currentUserAtom, 
  chatsAtom, 
  activeChatIdAtom, 
  activeChatAtom, 
  activeMessagesAtom,
  sidebarOpenAtom 
} from '@/atoms/chatAtoms';
import { sendMessageAtom, markAsReadAtom, receiveMessageAtom, updateMessageStatusAtom } from '@/atoms/messageActions';
import { isAuthenticatedAtom, authUserAtom } from '@/atoms/authAtoms';
import { loadChatsAtom, loadMessagesAtom, chatsLoadingAtom } from '@/atoms/chatActions';
import { useChatSocket } from '@/hooks/useChatSocket';
import Sidebar from '@/components/Sidebar';
import ChatHeader from '@/components/ChatHeader';
import MessageBubble from '@/components/MessageBubble';
import MessageInput from '@/components/MessageInput';
import ConnectionStatus from '@/components/ConnectionStatus';
import AuthForm from '@/components/AuthForm';
import { useEffect } from 'react';

export default function Home() {
  // Auth state
  const isAuthenticated = useAtomValue(isAuthenticatedAtom);
  const authUser = useAtomValue(authUserAtom);
  
  // Chat state
  const currentUser = useAtomValue(currentUserAtom);
  const chats = useAtomValue(chatsAtom);
  const [activeChat, setActiveChat] = useAtom(activeChatIdAtom);
  const activeChatData = useAtomValue(activeChatAtom);
  const activeMessages = useAtomValue(activeMessagesAtom);
  const [sidebarOpen, setSidebarOpen] = useAtom(sidebarOpenAtom);
  
  const sendMessage = useSetAtom(sendMessageAtom);
  const markAsRead = useSetAtom(markAsReadAtom);
  const receiveMessage = useSetAtom(receiveMessageAtom);
  const updateMessageStatus = useSetAtom(updateMessageStatusAtom);
  
  // Backend data loading
  const loadChats = useSetAtom(loadChatsAtom);
  const loadMessages = useSetAtom(loadMessagesAtom);
  const chatsLoading = useAtomValue(chatsLoadingAtom);
  
  // WebSocket hook - only initialize if authenticated
  const { 
    isConnected, 
    connectionStatus, 
    lastMessage, 
    sendMessage: sendSocketMessage, 
    joinRoom,
    leaveRoom 
  } = useChatSocket();

  // Handle incoming WebSocket messages
  useEffect(() => {
    if (lastMessage) {
      switch (lastMessage.type) {
        case 'message':
          // Received a new message
          if (lastMessage.data && lastMessage.data.roomId) {
            receiveMessage({
              chatId: lastMessage.data.roomId,
              message: {
                id: lastMessage.data.id || Date.now().toString(),
                senderId: lastMessage.data.senderId,
                content: lastMessage.data.content,
                timestamp: new Date(lastMessage.data.timestamp || lastMessage.timestamp),
                isRead: false,
                isSent: true
              }
            });
          }
          break;
          
        case 'message_read':
          // Message was read by recipient
          if (lastMessage.data && lastMessage.data.messageId) {
            updateMessageStatus({
              messageId: lastMessage.data.messageId,
              chatId: lastMessage.data.roomId,
              status: 'read'
            });
          }
          break;
          
        default:
          console.log('Unhandled message type:', lastMessage.type);
      }
    }
  }, [lastMessage, receiveMessage, updateMessageStatus]);

  // Load chats when user is authenticated
  useEffect(() => {
    if (isAuthenticated && authUser) {
      loadChats();
    }
  }, [isAuthenticated, authUser, loadChats]);

  // Load messages when active chat changes
  useEffect(() => {
    if (activeChat) {
      loadMessages(activeChat);
    }
  }, [activeChat, loadMessages]);

  // Join room when active chat changes
  useEffect(() => {
    if (activeChat && isConnected && authUser) {
      joinRoom({ roomId: activeChat, userId: authUser.userId });
    }
  }, [activeChat, isConnected, joinRoom, authUser]);

  // Mark messages as read when chat changes
  useEffect(() => {
    if (activeChat) {
      markAsRead(activeChat);
    }
  }, [activeChat, markAsRead]);

  const handleSendMessage = (content: string) => {
    if (activeChat) {
      sendMessage({ 
        chatId: activeChat, 
        content, 
        sendViaSocket: sendSocketMessage 
      });
    }
  };

  // Show auth form if not authenticated
  if (!isAuthenticated) {
    return <AuthForm />;
  }

  return (
    <div className="flex h-screen bg-gray-50 dark:bg-gray-900">
      {/* Connection Status */}
      <ConnectionStatus 
        status={connectionStatus} 
        isVisible={connectionStatus !== 'connected'}
      />
      
      {/* Sidebar */}
      <Sidebar
        currentUser={currentUser}
        chats={chats}
        activeChat={activeChat}
        onChatSelect={setActiveChat}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col lg:ml-0">
        {activeChatData ? (
          <>
            {/* Chat Header */}
            <ChatHeader
              participant={activeChatData.participant}
              onMenuToggle={() => setSidebarOpen(true)}
            />

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {activeMessages.map((message) => (
                <MessageBubble
                  key={message.id}
                  message={message}
                  isOwn={message.senderId === currentUser.id}
                  sender={message.senderId !== currentUser.id ? activeChatData.participant : undefined}
                  showAvatar={message.senderId !== currentUser.id}
                />
              ))}
            </div>

            {/* Message Input */}
            <MessageInput onSendMessage={handleSendMessage} />
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center bg-gray-100 dark:bg-gray-800">
            <div className="text-center">
              <div className="w-24 h-24 mx-auto mb-4 bg-gray-300 dark:bg-gray-600 rounded-full flex items-center justify-center">
                <svg className="w-12 h-12 text-gray-500 dark:text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
              </div>
              {chatsLoading ? (
                <div className="text-center">
                  <div className="animate-spin w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full mx-auto mb-4"></div>
                  <h2 className="text-xl font-medium text-gray-900 dark:text-white mb-2">
                    Loading your chats...
                  </h2>
                </div>
              ) : chats.length === 0 ? (
                <div className="text-center">
                  <h2 className="text-xl font-medium text-gray-900 dark:text-white mb-2">
                    No chats yet
                  </h2>
                  <p className="text-gray-500 dark:text-gray-400">
                    Start a new conversation to begin chatting
                  </p>
                </div>
              ) : (
                <div className="text-center">
                  <h2 className="text-xl font-medium text-gray-900 dark:text-white mb-2">
                    Select a chat to start messaging
                  </h2>
                  <p className="text-gray-500 dark:text-gray-400">
                    Choose a conversation from the sidebar to begin chatting
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}