import { create } from 'zustand';
import { chatAPI, messageAPI } from '@/lib/api';

export const useChatStore = create((set, get) => ({
  chats: [],
  currentChat: null,
  messages: [],
  users: [],
  isLoading: false,
  error: null,
  typingUsers: {},

  // Chat actions
  setChats: (chats) => set({ chats }),
  
  fetchChats: async () => {
    set({ isLoading: true, error: null });
    try {
      const response = await chatAPI.getChats();
      set({ 
        chats: response.data.data.chats, 
        isLoading: false 
      });
    } catch (error) {
      set({ 
        error: error.response?.data?.message || 'Failed to fetch chats', 
        isLoading: false 
      });
    }
  },

  setCurrentChat: (chat) => set({ currentChat: chat }),

  fetchChat: async (chatId) => {
    set({ isLoading: true, error: null });
    try {
      const response = await chatAPI.getChat(chatId);
      set({ 
        currentChat: response.data.data.chat, 
        messages: response.data.data.chat.messages || [],
        isLoading: false 
      });
    } catch (error) {
      set({ 
        error: error.response?.data?.message || 'Failed to fetch chat', 
        isLoading: false 
      });
    }
  },

  createIndividualChat: async (userId) => {
    set({ isLoading: true, error: null });
    try {
      const response = await chatAPI.createIndividualChat(userId);
      const newChat = response.data.data.chat;
      
      set((state) => ({
        chats: [newChat, ...state.chats.filter(c => c.id !== newChat.id)],
        currentChat: newChat,
        isLoading: false
      }));
      
      return { success: true, chat: newChat };
    } catch (error) {
      set({ 
        error: error.response?.data?.message || 'Failed to create chat', 
        isLoading: false 
      });
      return { success: false, error: error.response?.data?.message };
    }
  },

  createGroup: async (name, memberIds) => {
    set({ isLoading: true, error: null });
    try {
      const response = await chatAPI.createGroup({ name, memberIds });
      const newGroup = response.data.data.chat;
      
      set((state) => ({
        chats: [newGroup, ...state.chats],
        currentChat: newGroup,
        isLoading: false
      }));
      
      return { success: true, chat: newGroup };
    } catch (error) {
      set({ 
        error: error.response?.data?.message || 'Failed to create group', 
        isLoading: false 
      });
      return { success: false, error: error.response?.data?.message };
    }
  },

  deleteChat: async (chatId) => {
    try {
      await chatAPI.deleteChat(chatId);
      set((state) => ({
        chats: state.chats.filter(c => c.id !== chatId),
        currentChat: state.currentChat?.id === chatId ? null : state.currentChat
      }));
      return { success: true };
    } catch (error) {
      return { success: false, error: error.response?.data?.message };
    }
  },

  // Message actions
  setMessages: (messages) => set({ messages }),
  
  fetchMessages: async (chatId) => {
    try {
      const response = await messageAPI.getMessages(chatId);
      set({ messages: response.data.data.messages });
    } catch (error) {
      console.error('Failed to fetch messages:', error);
    }
  },

  addMessage: (message) => {
    set((state) => {
      // Check if message already exists
      if (state.messages.find(m => m.id === message.id)) {
        return state;
      }
      
      const newMessages = [...state.messages, message];
      
      // Update last message in chat list
      const updatedChats = state.chats.map(chat => {
        if (chat.id === message.chatId) {
          return {
            ...chat,
            lastMessage: {
              id: message.id,
              content: message.content,
              messageType: message.messageType,
              createdAt: message.createdAt,
              sender: message.sender
            }
          };
        }
        return chat;
      });
      
      // Sort chats by last message time
      updatedChats.sort((a, b) => {
        const aTime = a.lastMessage?.createdAt || a.createdAt;
        const bTime = b.lastMessage?.createdAt || b.createdAt;
        return new Date(bTime) - new Date(aTime);
      });
      
      return { 
        messages: newMessages,
        chats: updatedChats
      };
    });
  },

  updateMessageStatus: (chatId, status) => {
    set((state) => ({
      messages: state.messages.map(m => 
        m.chatId === chatId && m.senderId !== state.currentUser?.id
          ? { ...m, status }
          : m
      )
    }));
  },

  // Typing indicator
  setTypingUser: (chatId, userId, isTyping) => {
    set((state) => ({
      typingUsers: {
        ...state.typingUsers,
        [chatId]: isTyping 
          ? [...(state.typingUsers[chatId] || []), userId]
          : (state.typingUsers[chatId] || []).filter(id => id !== userId)
      }
    }));
  },

  // Users
  setUsers: (users) => set({ users }),
  
  fetchUsers: async (params) => {
    try {
      const response = await chatAPI.getUsers(params);
      set({ users: response.data.data.users });
    } catch (error) {
      console.error('Failed to fetch users:', error);
    }
  },

  clearError: () => set({ error: null }),
  clearCurrentChat: () => set({ currentChat: null, messages: [] }),
}));
