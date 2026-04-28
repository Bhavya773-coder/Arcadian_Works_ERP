import { useEffect, useRef, useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import MessageBubble from './MessageBubble';
import { 
  ArrowLeft, 
  MoreVertical, 
  Paperclip, 
  Send,
  Phone,
  Video,
  Search,
  X,
  Image as ImageIcon,
  File
} from 'lucide-react';
import { fileAPI } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';

export default function ChatWindow({ 
  currentUser, 
  chat, 
  messages, 
  onSendMessage,
  onStartTyping,
  onStopTyping,
  onBack 
}) {
  const [inputMessage, setInputMessage] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const fileInputRef = useRef(null);
  const { toast } = useToast();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleInputChange = (e) => {
    setInputMessage(e.target.value);
    
    // Typing indicator logic
    onStartTyping();
    
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    
    typingTimeoutRef.current = setTimeout(() => {
      onStopTyping();
    }, 1000);
  };

  const handleSend = () => {
    if (!inputMessage.trim()) return;
    
    onSendMessage(inputMessage);
    setInputMessage('');
    onStopTyping();
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFileUpload = async (e, type) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsUploading(true);
    setShowAttachMenu(false);

    try {
      const response = await fileAPI.uploadFile(file);
      const { fileUrl, fileName, fileSize } = response.data.data;

      const isImage = file.type.startsWith('image/');
      
      onSendMessage('', {
        fileUrl,
        fileName,
        fileSize,
        isImage
      });

      toast({
        title: 'File sent',
        description: `${fileName} has been sent successfully.`,
      });
    } catch (error) {
      toast({
        title: 'Upload failed',
        description: error.response?.data?.message || 'Failed to upload file',
        variant: 'destructive',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const getChatName = () => {
    if (chat.isGroup) return chat.name;
    const otherMember = chat.members?.find(m => m.userId !== currentUser?.id);
    return otherMember?.user?.name || 'Unknown';
  };

  const getChatStatus = () => {
    if (chat.isGroup) {
      return `${chat.members?.length || 0} members`;
    }
    return 'Online';
  };

  const getInitials = (name) => {
    return name?.split(' ').map(n => n[0]).join('').toUpperCase() || '?';
  };

  return (
    <div className="h-full flex flex-col bg-whatsapp-gray">
      {/* Header */}
      <div className="flex items-center p-3 bg-whatsapp-gray border-b border-gray-200">
        <Button 
          variant="ghost" 
          size="icon" 
          className="md:hidden mr-2"
          onClick={onBack}
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        
        <Avatar className="h-10 w-10 bg-whatsapp-primary text-white">
          <AvatarFallback>{chat.isGroup ? 'G' : getInitials(getChatName())}</AvatarFallback>
        </Avatar>
        
        <div className="ml-3 flex-1 min-w-0">
          <p className="font-semibold truncate">{getChatName()}</p>
          <p className="text-xs text-gray-500">{getChatStatus()}</p>
        </div>
        
        <div className="flex items-center space-x-1">
          <Button variant="ghost" size="icon" className="text-gray-600">
            <Search className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon" className="text-gray-600">
            <MoreVertical className="h-5 w-5" />
          </Button>
        </div>
      </div>

      {/* Messages Area */}
      <ScrollArea className="flex-1 p-4">
        <div className="space-y-2">
          {messages.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-gray-400">No messages yet</p>
              <p className="text-sm text-gray-300">Start the conversation!</p>
            </div>
          ) : (
            messages.map((message, index) => (
              <MessageBubble
                key={message.id}
                message={message}
                isOwn={message.senderId === currentUser?.id}
                showAvatar={
                  index === 0 || 
                  messages[index - 1]?.senderId !== message.senderId
                }
              />
            ))
          )}
          <div ref={messagesEndRef} />
        </div>
      </ScrollArea>

      {/* Input Area */}
      <div className="p-3 bg-whatsapp-gray border-t border-gray-200">
        {showAttachMenu && (
          <div className="absolute bottom-16 left-4 bg-white rounded-lg shadow-lg border p-2 space-y-1">
            <input
              type="file"
              ref={fileInputRef}
              onChange={(e) => handleFileUpload(e, 'image')}
              accept="image/*"
              className="hidden"
              id="image-input"
            />
            <label 
              htmlFor="image-input"
              className="flex items-center p-2 hover:bg-gray-100 rounded cursor-pointer"
            >
              <ImageIcon className="w-5 h-5 mr-2 text-purple-500" />
              <span className="text-sm">Image</span>
            </label>
            
            <input
              type="file"
              onChange={(e) => handleFileUpload(e, 'file')}
              className="hidden"
              id="file-input"
            />
            <label 
              htmlFor="file-input"
              className="flex items-center p-2 hover:bg-gray-100 rounded cursor-pointer"
            >
              <File className="w-5 h-5 mr-2 text-blue-500" />
              <span className="text-sm">Document</span>
            </label>
            
            <button 
              onClick={() => setShowAttachMenu(false)}
              className="flex items-center p-2 hover:bg-gray-100 rounded w-full"
            >
              <X className="w-5 h-5 mr-2 text-gray-500" />
              <span className="text-sm">Cancel</span>
            </button>
          </div>
        )}

        <div className="flex items-end space-x-2">
          <Button 
            variant="ghost" 
            size="icon"
            className="text-gray-600 flex-shrink-0"
            onClick={() => setShowAttachMenu(!showAttachMenu)}
            disabled={isUploading}
          >
            <Paperclip className={`h-5 w-5 ${isUploading ? 'animate-spin' : ''}`} />
          </Button>
          
          <div className="flex-1 bg-white rounded-lg">
            <Input
              placeholder="Type a message"
              value={inputMessage}
              onChange={handleInputChange}
              onKeyPress={handleKeyPress}
              className="border-0 bg-transparent focus-visible:ring-0"
              disabled={isUploading}
            />
          </div>
          
          <Button 
            onClick={handleSend}
            disabled={!inputMessage.trim() || isUploading}
            className="bg-whatsapp-primary hover:bg-whatsapp-dark flex-shrink-0"
            size="icon"
          >
            <Send className="h-5 w-5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
