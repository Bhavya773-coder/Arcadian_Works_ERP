import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Store connected users: { userId: socketId }
const connectedUsers = new Map();
// Store typing users: { chatId: Set(userIds) }
const typingUsers = new Map();

export const setupSocketHandlers = (io) => {
  io.on('connection', (socket) => {
    console.log(`🔌 User connected: ${socket.userId} (Socket: ${socket.id})`);
    
    // Register user
    connectedUsers.set(socket.userId, socket.id);
    
    // Join user's personal room
    socket.join(`user:${socket.userId}`);

    // Join all chat rooms the user is part of
    joinUserChats(socket, socket.userId);

    // Broadcast user online status
    socket.broadcast.emit('user:online', { userId: socket.userId });

    // Handle join chat
    socket.on('chat:join', async (data) => {
      const { chatId } = data;
      
      try {
        // Verify user is member of chat
        const membership = await prisma.chatMember.findFirst({
          where: {
            chatId,
            userId: socket.userId
          }
        });

        if (membership) {
          socket.join(`chat:${chatId}`);
          console.log(`👥 User ${socket.userId} joined chat ${chatId}`);
          
          // Mark messages as delivered
          await markMessagesDelivered(chatId, socket.userId);
          
          // Notify other members
          socket.to(`chat:${chatId}`).emit('chat:user_joined', {
            chatId,
            userId: socket.userId
          });
        }
      } catch (error) {
        console.error('Join chat error:', error);
      }
    });

    // Handle leave chat
    socket.on('chat:leave', (data) => {
      const { chatId } = data;
      socket.leave(`chat:${chatId}`);
      console.log(`👋 User ${socket.userId} left chat ${chatId}`);
    });

    // Handle send message
    socket.on('message:send', async (data) => {
      const { chatId, content, messageType = 'TEXT', fileUrl, fileName, fileSize, tempId } = data;
      
      try {
        // Verify user is member of chat
        const membership = await prisma.chatMember.findFirst({
          where: {
            chatId,
            userId: socket.userId
          }
        });

        if (!membership) {
          socket.emit('message:error', {
            error: 'Not authorized to send messages in this chat',
            tempId
          });
          return;
        }

        // Create message
        const message = await prisma.message.create({
          data: {
            chatId,
            senderId: socket.userId,
            content,
            messageType,
            fileUrl,
            fileName,
            fileSize,
            status: 'SENT'
          },
          include: {
            sender: {
              select: {
                id: true,
                name: true
              }
            }
          }
        });

        // Update chat updatedAt
        await prisma.chat.update({
          where: { id: chatId },
          data: { updatedAt: new Date() }
        });

        // Get chat members to notify
        const chatMembers = await prisma.chatMember.findMany({
          where: { chatId },
          select: { userId: true }
        });

        // Emit to chat room
        io.to(`chat:${chatId}`).emit('message:received', {
          message: {
            ...message,
            tempId // Include tempId for client to match
          }
        });

        // Send confirmation to sender
        socket.emit('message:sent', {
          message,
          tempId
        });

        // Check for offline users and send push notification trigger
        const onlineUserIds = [];
        for (const [userId, socketId] of connectedUsers.entries()) {
          if (io.sockets.sockets.get(socketId)?.rooms.has(`chat:${chatId}`)) {
            onlineUserIds.push(userId);
          }
        }

        const offlineMembers = chatMembers.filter(
          m => m.userId !== socket.userId && !onlineUserIds.includes(m.userId)
        );

        // Mark as delivered for online users
        for (const member of chatMembers) {
          if (member.userId !== socket.userId && onlineUserIds.includes(member.userId)) {
            // Will be marked seen when they actually view it
          }
        }

        console.log(`📨 Message sent in chat ${chatId} by ${socket.userId}`);
      } catch (error) {
        console.error('Send message error:', error);
        socket.emit('message:error', {
          error: 'Failed to send message',
          tempId
        });
      }
    });

    // Handle typing indicator
    socket.on('typing:start', (data) => {
      const { chatId } = data;
      
      if (!typingUsers.has(chatId)) {
        typingUsers.set(chatId, new Set());
      }
      typingUsers.get(chatId).add(socket.userId);

      socket.to(`chat:${chatId}`).emit('typing:update', {
        chatId,
        userId: socket.userId,
        userName: socket.userEmail, // Will be replaced with actual name
        isTyping: true
      });
    });

    socket.on('typing:stop', (data) => {
      const { chatId } = data;
      
      if (typingUsers.has(chatId)) {
        typingUsers.get(chatId).delete(socket.userId);
      }

      socket.to(`chat:${chatId}`).emit('typing:update', {
        chatId,
        userId: socket.userId,
        isTyping: false
      });
    });

    // Handle message seen
    socket.on('message:seen', async (data) => {
      const { messageId, chatId } = data;
      
      try {
        await prisma.message.updateMany({
          where: {
            chatId,
            senderId: { not: socket.userId },
            status: { not: 'SEEN' }
          },
          data: { status: 'SEEN' }
        });

        // Notify sender that messages were seen
        const messages = await prisma.message.findMany({
          where: {
            chatId,
            status: 'SEEN'
          },
          select: {
            id: true,
            senderId: true
          }
        });

        const senderIds = [...new Set(messages.map(m => m.senderId))];
        
        for (const senderId of senderIds) {
          const senderSocketId = connectedUsers.get(senderId);
          if (senderSocketId) {
            io.to(senderSocketId).emit('message:status_update', {
              chatId,
              status: 'SEEN',
              seenBy: socket.userId,
              timestamp: new Date().toISOString()
            });
          }
        }
      } catch (error) {
        console.error('Message seen error:', error);
      }
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      console.log(`🔌 User disconnected: ${socket.userId} (Socket: ${socket.id})`);
      
      connectedUsers.delete(socket.userId);
      
      // Clear typing status from all chats
      for (const [chatId, users] of typingUsers.entries()) {
        if (users.has(socket.userId)) {
          users.delete(socket.userId);
          socket.to(`chat:${chatId}`).emit('typing:update', {
            chatId,
            userId: socket.userId,
            isTyping: false
          });
        }
      }

      // Broadcast user offline status
      socket.broadcast.emit('user:offline', { 
        userId: socket.userId,
        timestamp: new Date().toISOString()
      });
    });
  });
};

// Helper function to join user to all their chat rooms
async function joinUserChats(socket, userId) {
  try {
    const memberships = await prisma.chatMember.findMany({
      where: { userId },
      select: { chatId: true }
    });

    for (const membership of memberships) {
      socket.join(`chat:${membership.chatId}`);
    }

    console.log(`✅ User ${userId} joined ${memberships.length} chat rooms`);
  } catch (error) {
    console.error('Join user chats error:', error);
  }
}

// Helper function to mark messages as delivered
async function markMessagesDelivered(chatId, userId) {
  try {
    await prisma.message.updateMany({
      where: {
        chatId,
        senderId: { not: userId },
        status: 'SENT'
      },
      data: { status: 'DELIVERED' }
    });
  } catch (error) {
    console.error('Mark delivered error:', error);
  }
}

export { connectedUsers, typingUsers };
