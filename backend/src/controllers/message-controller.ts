import Message from '@/models/Message';
import Room from '@/models/Room';

export class MessageController {
  static async createMessage(messageData: {
    roomId: string;
    senderId: string;
    content: string;
    messageType: 'text' | 'image' | 'file' | 'voice';
    replyTo?: string;
  }): Promise<any> {
    const message = await Message.create({
      roomId: messageData.roomId,
      senderId: messageData.senderId,
      content: messageData.content,
      messageType: messageData.messageType,
      replyTo: messageData.replyTo,
      isEdited: false,
      deliveredTo: [],
      readBy: []
    });

    await Room.updateOne(
      { _id: messageData.roomId },
      {
        $set: {
          lastMessage: message._id,
          lastActivity: new Date()
        }
      }
    );

    return message.toJSON();
  }

  static async getMessages(roomId: string, page = 1, limit = 50): Promise<{
    messages: any[];
    total: number;
    page: number;
    pages: number;
  }> {
    const skip = (page - 1) * limit;

    const messages = await Message
      .find({ roomId })
      .populate({
        path: 'senderId',
        select: 'username avatar'
      })
      .populate({
        path: 'replyTo',
        select: 'content senderId messageType createdAt'
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Message.countDocuments({ roomId });
    const pages = Math.ceil(total / limit);

    return {
      messages: messages.reverse().map(msg => msg.toJSON()),
      total,
      page,
      pages
    };
  }

  static async markAsDelivered(messageId: string, userId: string): Promise<boolean> {
    const result = await Message.updateOne(
      {
        _id: messageId,
        deliveredTo: { $ne: userId }
      },
      {
        $push: { deliveredTo: userId }
      }
    );

    return result.modifiedCount > 0;
  }

  static async markAsRead(messageId: string, userId: string): Promise<boolean> {
    const readReceipt = {
      userId: userId,
      readAt: new Date()
    };

    const result = await Message.updateOne(
      {
        _id: messageId,
        'readBy.userId': { $ne: userId }
      },
      {
        $push: { readBy: readReceipt }
      }
    );

    return result.modifiedCount > 0;
  }

  static async editMessage(messageId: string, senderId: string, newContent: string): Promise<boolean> {
    const result = await Message.updateOne(
      {
        _id: messageId,
        senderId: senderId
      },
      {
        $set: {
          content: newContent,
          isEdited: true,
          editedAt: new Date()
        }
      }
    );

    return result.modifiedCount > 0;
  }

  static async deleteMessage(messageId: string, senderId: string): Promise<boolean> {
    const result = await Message.deleteOne({
      _id: messageId,
      senderId: senderId
    });

    return result.deletedCount > 0;
  }

  static async getUnreadMessagesCount(roomId: string, userId: string): Promise<number> {
    const count = await Message.countDocuments({
      roomId: roomId,
      senderId: { $ne: userId },
      'readBy.userId': { $ne: userId }
    });

    return count;
  }
}