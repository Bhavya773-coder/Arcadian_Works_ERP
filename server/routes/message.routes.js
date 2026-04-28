import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();
const prisma = new PrismaClient();

// @route   GET /api/messages/:chatId
// @desc    Get messages for a chat
// @access  Private
router.get('/:chatId', authenticate, async (req, res) => {
  try {
    const { chatId } = req.params;
    const { page = 1, limit = 50 } = req.query;

    // Check if user is member of chat
    const membership = await prisma.chatMember.findFirst({
      where: {
        chatId,
        userId: req.user.id
      }
    });

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view these messages'
      });
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const messages = await prisma.message.findMany({
      where: { chatId },
      include: {
        sender: {
          select: {
            id: true,
            name: true
          }
        }
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: parseInt(limit)
    });

    // Mark messages as seen
    await prisma.message.updateMany({
      where: {
        chatId,
        senderId: { not: req.user.id },
        status: { not: 'SEEN' }
      },
      data: { status: 'SEEN' }
    });

    res.json({
      success: true,
      count: messages.length,
      data: { messages: messages.reverse() }
    });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching messages'
    });
  }
});

// @route   POST /api/messages
// @desc    Send a message (REST API fallback)
// @access  Private
router.post('/', authenticate, async (req, res) => {
  try {
    const { chatId, content, messageType = 'TEXT', fileUrl, fileName, fileSize } = req.body;

    if (!chatId) {
      return res.status(400).json({
        success: false,
        message: 'Chat ID is required'
      });
    }

    if (!content && !fileUrl) {
      return res.status(400).json({
        success: false,
        message: 'Message content or file is required'
      });
    }

    // Check if user is member of chat
    const membership = await prisma.chatMember.findFirst({
      where: {
        chatId,
        userId: req.user.id
      }
    });

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to send messages in this chat'
      });
    }

    const message = await prisma.message.create({
      data: {
        chatId,
        senderId: req.user.id,
        content,
        messageType,
        fileUrl,
        fileName,
        fileSize
      },
      include: {
        sender: {
          select: {
            id: true,
            name: true
          }
        },
        chat: {
          include: {
            members: {
              select: {
                userId: true
              }
            }
          }
        }
      }
    });

    // Update chat updatedAt
    await prisma.chat.update({
      where: { id: chatId },
      data: { updatedAt: new Date() }
    });

    res.status(201).json({
      success: true,
      message: 'Message sent successfully',
      data: { message }
    });
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while sending message'
    });
  }
});

// @route   PUT /api/messages/:id/status
// @desc    Update message status
// @access  Private
router.put('/:id/status', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const message = await prisma.message.findFirst({
      where: {
        id,
        chat: {
          members: {
            some: {
              userId: req.user.id
            }
          }
        }
      }
    });

    if (!message) {
      return res.status(404).json({
        success: false,
        message: 'Message not found'
      });
    }

    await prisma.message.update({
      where: { id },
      data: { status }
    });

    res.json({
      success: true,
      message: 'Message status updated'
    });
  } catch (error) {
    console.error('Update message status error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while updating message status'
    });
  }
});

// @route   DELETE /api/messages/:id
// @desc    Delete a message (only sender can delete)
// @access  Private
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const message = await prisma.message.findFirst({
      where: {
        id,
        senderId: req.user.id
      }
    });

    if (!message) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this message'
      });
    }

    await prisma.message.delete({
      where: { id }
    });

    res.json({
      success: true,
      message: 'Message deleted successfully'
    });
  } catch (error) {
    console.error('Delete message error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while deleting message'
    });
  }
});

export default router;
