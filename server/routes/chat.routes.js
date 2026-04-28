import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();
const prisma = new PrismaClient();

// @route   GET /api/chats
// @desc    Get all chats for current user
// @access  Private
router.get('/', authenticate, async (req, res) => {
  try {
    const chats = await prisma.chat.findMany({
      where: {
        members: {
          some: {
            userId: req.user.id
          }
        }
      },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true
              }
            }
          }
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            id: true,
            content: true,
            messageType: true,
            createdAt: true,
            sender: {
              select: {
                id: true,
                name: true
              }
            }
          }
        },
        _count: {
          select: {
            messages: {
              where: {
                status: { not: 'SEEN' },
                senderId: { not: req.user.id }
              }
            }
          }
        }
      },
      orderBy: {
        updatedAt: 'desc'
      }
    });

    // Format chats with last message and unread count
    const formattedChats = chats.map(chat => {
      const otherMembers = chat.members.filter(m => m.userId !== req.user.id);
      const isGroup = chat.isGroup;
      
      return {
        id: chat.id,
        isGroup,
        name: isGroup ? chat.name : otherMembers[0]?.user.name,
        avatar: null, // Can be added later
        members: chat.members.map(m => ({
          id: m.id,
          userId: m.userId,
          isAdmin: m.isAdmin,
          user: m.user
        })),
        lastMessage: chat.messages[0] || null,
        unreadCount: chat._count.messages,
        createdAt: chat.createdAt
      };
    });

    res.json({
      success: true,
      count: formattedChats.length,
      data: { chats: formattedChats }
    });
  } catch (error) {
    console.error('Get chats error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching chats'
    });
  }
});

// @route   POST /api/chats/individual
// @desc    Create or get individual chat
// @access  Private
router.post('/individual', authenticate, async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: 'User ID is required'
      });
    }

    // Check if chat already exists
    const existingChat = await prisma.chat.findFirst({
      where: {
        isGroup: false,
        AND: [
          { members: { some: { userId: req.user.id } } },
          { members: { some: { userId } } }
        ]
      },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true
              }
            }
          }
        }
      }
    });

    if (existingChat) {
      return res.json({
        success: true,
        data: { chat: existingChat }
      });
    }

    // Create new individual chat
    const chat = await prisma.chat.create({
      data: {
        isGroup: false,
        members: {
          create: [
            { userId: req.user.id },
            { userId }
          ]
        }
      },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true
              }
            }
          }
        }
      }
    });

    res.status(201).json({
      success: true,
      message: 'Chat created successfully',
      data: { chat }
    });
  } catch (error) {
    console.error('Create individual chat error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while creating chat'
    });
  }
});

// @route   POST /api/chats/group
// @desc    Create group chat
// @access  Private
router.post('/group', authenticate, async (req, res) => {
  try {
    const { name, memberIds } = req.body;

    if (!name || !memberIds || !Array.isArray(memberIds) || memberIds.length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Group name and at least 2 other members are required'
      });
    }

    // Create group chat
    const chat = await prisma.chat.create({
      data: {
        isGroup: true,
        name,
        createdBy: req.user.id,
        members: {
          create: [
            { userId: req.user.id, isAdmin: true },
            ...memberIds.map(id => ({ userId: id, isAdmin: false }))
          ]
        }
      },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true
              }
            }
          }
        }
      }
    });

    res.status(201).json({
      success: true,
      message: 'Group created successfully',
      data: { chat }
    });
  } catch (error) {
    console.error('Create group error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while creating group'
    });
  }
});

// @route   GET /api/chats/:id
// @desc    Get chat details
// @access  Private
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const chat = await prisma.chat.findFirst({
      where: {
        id,
        members: {
          some: {
            userId: req.user.id
          }
        }
      },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                role: true
              }
            }
          }
        },
        messages: {
          orderBy: { createdAt: 'asc' },
          include: {
            sender: {
              select: {
                id: true,
                name: true
              }
            }
          }
        }
      }
    });

    if (!chat) {
      return res.status(404).json({
        success: false,
        message: 'Chat not found'
      });
    }

    res.json({
      success: true,
      data: { chat }
    });
  } catch (error) {
    console.error('Get chat error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching chat'
    });
  }
});

// @route   PUT /api/chats/:id/members
// @desc    Add member to group
// @access  Private
router.put('/:id/members', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { userId } = req.body;

    // Check if user is admin
    const chat = await prisma.chat.findFirst({
      where: {
        id,
        isGroup: true,
        members: {
          some: {
            userId: req.user.id,
            isAdmin: true
          }
        }
      }
    });

    if (!chat) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to add members'
      });
    }

    // Add member
    await prisma.chatMember.create({
      data: {
        userId,
        chatId: id,
        isAdmin: false
      }
    });

    res.json({
      success: true,
      message: 'Member added successfully'
    });
  } catch (error) {
    console.error('Add member error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while adding member'
    });
  }
});

// @route   DELETE /api/chats/:id/members/:userId
// @desc    Remove member from group
// @access  Private
router.delete('/:id/members/:userId', authenticate, async (req, res) => {
  try {
    const { id, userId } = req.params;

    // Check if user is admin
    const chat = await prisma.chat.findFirst({
      where: {
        id,
        isGroup: true,
        members: {
          some: {
            userId: req.user.id,
            isAdmin: true
          }
        }
      }
    });

    if (!chat) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to remove members'
      });
    }

    // Remove member
    await prisma.chatMember.deleteMany({
      where: {
        chatId: id,
        userId
      }
    });

    res.json({
      success: true,
      message: 'Member removed successfully'
    });
  } catch (error) {
    console.error('Remove member error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while removing member'
    });
  }
});

// @route   DELETE /api/chats/:id
// @desc    Delete chat (only for individual chats or group admins)
// @access  Private
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const chat = await prisma.chat.findFirst({
      where: {
        id,
        OR: [
          { isGroup: false },
          {
            isGroup: true,
            members: {
              some: {
                userId: req.user.id,
                isAdmin: true
              }
            }
          }
        ]
      }
    });

    if (!chat) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this chat'
      });
    }

    await prisma.chat.delete({
      where: { id }
    });

    res.json({
      success: true,
      message: 'Chat deleted successfully'
    });
  } catch (error) {
    console.error('Delete chat error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while deleting chat'
    });
  }
});

export default router;
