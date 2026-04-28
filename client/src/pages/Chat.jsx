import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/authStore';
import { useChatStore } from '@/store/chatStore';
import { useSocket } from '@/hooks/useSocket';
import { chatAPI, userAPI } from '@/lib/api';

import Sidebar from '@/components/chat/Sidebar';
import ChatWindow from '@/components/chat/ChatWindow';
import WelcomeScreen from '@/components/chat/WelcomeScreen';
import CreateGroupModal from '@/components/chat/CreateGroupModal';
import { Button } from '@/components/ui/button';
import { LogOut, Menu } from 'lucide-react';

export default function Chat() {
  const { user, logout } = useAuthStore();
  const { 
    chats, 
    currentChat, 
    messages, 
    fetchChats, 
    setCurrentChat, 
    setMessages,
    addMessage,
    clearCurrentChat
  } = useChatStore();
  
  const [showSidebar, setShowSidebar] = useState(true);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [users, setUsers] = useState([]);
  
  const token = localStorage.getItem('token');
  const { 
    joinChat, 
    leaveChat, 
    sendMessage, 
    startTyping, 
    stopTyping, 
    markMessagesSeen 
  } = useSocket(token);

  // Fetch initial data
  useEffect(() => {
    fetchChats();
    fetchUsers();
  }, []);

  // Handle current chat changes
  useEffect(() => {
    if (currentChat) {
      joinChat(currentChat.id);
      markMessagesSeen(currentChat.id);
      
      return () => {
        leaveChat(currentChat.id);
      };
    }
  }, [currentChat?.id]);

  const fetchUsers = async () => {
    try {
      const response = await userAPI.getUsers();
      setUsers(response.data.data.users);
    } catch (error) {
      console.error('Failed to fetch users:', error);
    }
  };

  const handleChatSelect = (chat) => {
    setCurrentChat(chat);
    if (window.innerWidth < 768) {
      setShowSidebar(false);
    }
  };

  const handleSendMessage = (content, fileData = null) => {
    if (!currentChat) return;

    const tempId = Date.now().toString();
    const messageData = {
      chatId: currentChat.id,
      content,
      messageType: fileData ? (fileData.isImage ? 'IMAGE' : 'FILE') : 'TEXT',
      fileUrl: fileData?.fileUrl,
      fileName: fileData?.fileName,
      fileSize: fileData?.fileSize,
      tempId,
    };

    // Optimistically add message
    const optimisticMessage = {
      id: tempId,
      ...messageData,
      senderId: user.id,
      sender: { id: user.id, name: user.name },
      status: 'SENT',
      createdAt: new Date().toISOString(),
    };
    
    addMessage(optimisticMessage);
    
    // Send via socket
    sendMessage(messageData);
  };

  const handleCreateChat = async (userId) => {
    const result = await useChatStore.getState().createIndividualChat(userId);
    if (result.success) {
      handleChatSelect(result.chat);
    }
    return result;
  };

  const handleCreateGroup = async (name, memberIds) => {
    const result = await useChatStore.getState().createGroup(name, memberIds);
    if (result.success) {
      handleChatSelect(result.chat);
      setShowCreateGroup(false);
    }
    return result;
  };

  const handleLogout = () => {
    logout();
    clearCurrentChat();
  };

  return (
    <div className="h-screen flex bg-gray-100">
      {/* Mobile menu button */}
      <div className="md:hidden fixed top-4 left-4 z-50">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setShowSidebar(!showSidebar)}
          className="bg-white shadow-md"
        >
          <Menu className="h-5 w-5" />
        </Button>
      </div>

      {/* Sidebar */}
      <div className={`
        ${showSidebar ? 'translate-x-0' : '-translate-x-full'}
        md:translate-x-0
        fixed md:static
        z-40
        w-full md:w-80 lg:w-96
        h-full
        transition-transform duration-300
      `}>
        <Sidebar
          currentUser={user}
          chats={chats}
          users={users}
          currentChat={currentChat}
          onChatSelect={handleChatSelect}
          onCreateChat={handleCreateChat}
          onCreateGroup={() => setShowCreateGroup(true)}
          onLogout={handleLogout}
        />
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col h-full">
        {currentChat ? (
          <ChatWindow
            currentUser={user}
            chat={currentChat}
            messages={messages}
            onSendMessage={handleSendMessage}
            onStartTyping={() => startTyping(currentChat.id)}
            onStopTyping={() => stopTyping(currentChat.id)}
            onBack={() => setShowSidebar(true)}
          />
        ) : (
          <WelcomeScreen currentUser={user} />
        )}
      </div>

      {/* Create Group Modal */}
      {showCreateGroup && (
        <CreateGroupModal
          users={users}
          currentUser={user}
          onClose={() => setShowCreateGroup(false)}
          onCreate={handleCreateGroup}
        />
      )}
    </div>
  );
}
