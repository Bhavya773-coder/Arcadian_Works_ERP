import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { 
  Search, 
  Plus, 
  Users, 
  MessageCircle, 
  LogOut, 
  MoreVertical,
  Check,
  CheckCheck,
  Clock
} from 'lucide-react';
import { format, isToday, isYesterday, isThisWeek } from 'date-fns';

export default function Sidebar({ 
  currentUser, 
  chats, 
  users, 
  currentChat, 
  onChatSelect, 
  onCreateChat,
  onCreateGroup,
  onLogout 
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [showNewChat, setShowNewChat] = useState(false);

  const filteredChats = chats.filter(chat => 
    chat.name?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredUsers = users.filter(user => 
    user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    user.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const formatTime = (dateString) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    
    if (isToday(date)) {
      return format(date, 'h:mm a');
    } else if (isYesterday(date)) {
      return 'Yesterday';
    } else if (isThisWeek(date)) {
      return format(date, 'EEE');
    } else {
      return format(date, 'M/d/yy');
    }
  };

  const getInitials = (name) => {
    return name?.split(' ').map(n => n[0]).join('').toUpperCase() || '?';
  };

  const getMessageStatusIcon = (status) => {
    switch (status) {
      case 'SEEN':
        return <CheckCheck className="w-3 h-3 text-blue-500" />;
      case 'DELIVERED':
        return <CheckCheck className="w-3 h-3 text-gray-400" />;
      case 'SENT':
        return <Check className="w-3 h-3 text-gray-400" />;
      default:
        return <Clock className="w-3 h-3 text-gray-400" />;
    }
  };

  return (
    <div className="h-full flex flex-col bg-white border-r border-gray-200">
      {/* Header */}
      <div className="p-4 bg-whatsapp-primary text-white">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-3">
            <Avatar className="h-10 w-10 bg-white text-whatsapp-primary">
              <AvatarFallback>{getInitials(currentUser?.name)}</AvatarFallback>
            </Avatar>
            <div>
              <p className="font-semibold">{currentUser?.name}</p>
              <p className="text-xs text-white/80 capitalize">{currentUser?.role?.toLowerCase()}</p>
            </div>
          </div>
          <div className="flex items-center space-x-1">
            <Button variant="ghost" size="icon" className="text-white hover:bg-white/20">
              <MoreVertical className="h-5 w-5" />
            </Button>
            <Button variant="ghost" size="icon" className="text-white hover:bg-white/20" onClick={onLogout}>
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <Input
            placeholder="Search or start new chat"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 bg-white/10 border-0 text-white placeholder:text-white/70 focus-visible:ring-white/30"
          />
        </div>
      </div>

      {/* New Chat / Group Buttons */}
      <div className="p-3 flex space-x-2 bg-gray-50 border-b">
        <Button 
          variant="outline" 
          className="flex-1 text-sm"
          onClick={() => setShowNewChat(!showNewChat)}
        >
          <Plus className="w-4 h-4 mr-1" />
          New Chat
        </Button>
        <Button 
          variant="outline" 
          className="flex-1 text-sm"
          onClick={onCreateGroup}
        >
          <Users className="w-4 h-4 mr-1" />
          New Group
        </Button>
      </div>

      {/* Chat List or User List */}
      <ScrollArea className="flex-1">
        {showNewChat ? (
          <div className="p-3">
            <h3 className="text-sm font-semibold text-gray-500 mb-2 px-2">Select a user to chat</h3>
            {filteredUsers.length === 0 ? (
              <p className="text-center text-gray-400 py-8">No users found</p>
            ) : (
              filteredUsers.map(user => (
                <div
                  key={user.id}
                  onClick={() => {
                    onCreateChat(user.id);
                    setShowNewChat(false);
                    setSearchQuery('');
                  }}
                  className="flex items-center p-3 hover:bg-gray-50 cursor-pointer rounded-lg"
                >
                  <Avatar className="h-12 w-12 bg-whatsapp-primary text-white">
                    <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
                  </Avatar>
                  <div className="ml-3 flex-1">
                    <p className="font-medium">{user.name}</p>
                    <p className="text-sm text-gray-500">{user.email}</p>
                  </div>
                  <MessageCircle className="w-5 h-5 text-gray-400" />
                </div>
              ))
            )}
          </div>
        ) : (
          <div>
            {filteredChats.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-gray-400 mb-2">No chats yet</p>
                <Button variant="ghost" onClick={() => setShowNewChat(true)}>
                  Start a conversation
                </Button>
              </div>
            ) : (
              filteredChats.map(chat => {
                const isActive = currentChat?.id === chat.id;
                const lastMessage = chat.lastMessage;
                const isOwnMessage = lastMessage?.sender?.id === currentUser?.id;

                return (
                  <div
                    key={chat.id}
                    onClick={() => onChatSelect(chat)}
                    className={`
                      flex items-center p-3 cursor-pointer transition-colors
                      ${isActive ? 'bg-whatsapp-gray' : 'hover:bg-gray-50'}
                    `}
                  >
                    <Avatar className="h-12 w-12 bg-whatsapp-primary text-white">
                      <AvatarFallback>
                        {chat.isGroup ? <Users className="w-5 h-5" /> : getInitials(chat.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="ml-3 flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p className="font-medium truncate">{chat.name || 'Unknown'}</p>
                        {lastMessage && (
                          <span className="text-xs text-gray-400">
                            {formatTime(lastMessage.createdAt)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between mt-0.5">
                        <p className="text-sm text-gray-500 truncate flex items-center">
                          {lastMessage ? (
                            <>
                              {isOwnMessage && (
                                <span className="mr-1">
                                  {getMessageStatusIcon(lastMessage.status)}
                                </span>
                              )}
                              {lastMessage.messageType === 'FILE' && '📎 '}
                              {lastMessage.messageType === 'IMAGE' && '🖼️ '}
                              {lastMessage.content || 'File'}
                            </>
                          ) : (
                            <span className="italic">No messages yet</span>
                          )}
                        </p>
                        {chat.unreadCount > 0 && (
                          <span className="bg-whatsapp-secondary text-white text-xs rounded-full px-2 py-0.5 min-w-[20px] text-center">
                            {chat.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
