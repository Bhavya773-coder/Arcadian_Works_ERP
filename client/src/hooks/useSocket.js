import { useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useChatStore } from '@/store/chatStore';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export const useSocket = (token) => {
  const socketRef = useRef(null);
  const { addMessage, updateMessageStatus, setTypingUser } = useChatStore();

  useEffect(() => {
    if (!token) return;

    // Initialize socket connection
    socketRef.current = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket'],
    });

    const socket = socketRef.current;

    // Connection events
    socket.on('connect', () => {
      console.log('🔌 Socket connected:', socket.id);
    });

    socket.on('disconnect', (reason) => {
      console.log('🔌 Socket disconnected:', reason);
    });

    socket.on('connect_error', (error) => {
      console.error('Socket connection error:', error.message);
    });

    // Message events
    socket.on('message:received', ({ message }) => {
      console.log('📨 Message received:', message);
      addMessage(message);
    });

    socket.on('message:sent', ({ message }) => {
      console.log('✉️ Message sent confirmation:', message);
      addMessage(message);
    });

    socket.on('message:status_update', ({ chatId, status }) => {
      updateMessageStatus(chatId, status);
    });

    socket.on('message:error', ({ error, tempId }) => {
      console.error('Message error:', error, 'Temp ID:', tempId);
    });

    // Typing events
    socket.on('typing:update', ({ chatId, userId, isTyping }) => {
      setTypingUser(chatId, userId, isTyping);
    });

    // User status events
    socket.on('user:online', ({ userId }) => {
      console.log('🟢 User online:', userId);
    });

    socket.on('user:offline', ({ userId }) => {
      console.log('🔴 User offline:', userId);
    });

    // Cleanup
    return () => {
      socket.disconnect();
    };
  }, [token, addMessage, updateMessageStatus, setTypingUser]);

  // Socket actions
  const joinChat = useCallback((chatId) => {
    if (socketRef.current) {
      socketRef.current.emit('chat:join', { chatId });
    }
  }, []);

  const leaveChat = useCallback((chatId) => {
    if (socketRef.current) {
      socketRef.current.emit('chat:leave', { chatId });
    }
  }, []);

  const sendMessage = useCallback((data) => {
    if (socketRef.current) {
      socketRef.current.emit('message:send', data);
    }
  }, []);

  const startTyping = useCallback((chatId) => {
    if (socketRef.current) {
      socketRef.current.emit('typing:start', { chatId });
    }
  }, []);

  const stopTyping = useCallback((chatId) => {
    if (socketRef.current) {
      socketRef.current.emit('typing:stop', { chatId });
    }
  }, []);

  const markMessagesSeen = useCallback((chatId) => {
    if (socketRef.current) {
      socketRef.current.emit('message:seen', { chatId });
    }
  }, []);

  return {
    socket: socketRef.current,
    joinChat,
    leaveChat,
    sendMessage,
    startTyping,
    stopTyping,
    markMessagesSeen,
  };
};
