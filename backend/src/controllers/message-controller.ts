import { ObjectId } from 'mongodb';
import { database } from '@/utils/database';
import { Message, ReadReceipt } from '@/types';

export class MessageController {
  static async createMessage(messageData: {
    roomId: string;
    senderId: string;
    content: string;
    messageType: 'text' | 'image' | 'file' | 'voice';
    replyTo?: string;
  }): Promise<Message> {
    const collection = database.getCollection<Message>('messages');
    
    const message: Message = {
      roomId: new ObjectId(messageData.roomId),
      senderId: new ObjectId(messageData.senderId),
      content: messageData.content,
      messageType: messageData.messageType,
      replyTo: messageData.replyTo ? new ObjectId(messageData.replyTo) : undefined,
      isEdited: false,
      deliveredTo: [],
      readBy: [],
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await collection.insertOne(message);
    message._id = result.insertedId;

    await database.getCollection('rooms').updateOne(
      { _id: new ObjectId(messageData.roomId) },
      {
        $set: {
          lastMessage: result.insertedId,
          lastActivity: new Date(),
          updatedAt: new Date()
        }
      }
    );

    return message;
  }

  static async getMessages(roomId: string, page = 1, limit = 50): Promise<{
    messages: Message[];
    total: number;
    page: number;
    pages: number;
  }> {
    const collection = database.getCollection<Message>('messages');
    const skip = (page - 1) * limit;

    const pipeline = [
      { $match: { roomId: new ObjectId(roomId) } },
      { $sort: { createdAt: -1 } },
      {
        $facet: {
          messages: [
            { $skip: skip },
            { $limit: limit },
            {
              $lookup: {
                from: 'users',
                localField: 'senderId',
                foreignField: '_id',
                as: 'sender',
                pipeline: [
                  { $project: { username: 1, avatar: 1 } }
                ]
              }
            },
            {
              $lookup: {
                from: 'messages',
                localField: 'replyTo',
                foreignField: '_id',
                as: 'replyToMessage',
                pipeline: [
                  { $project: { content: 1, senderId: 1, messageType: 1, createdAt: 1 } }
                ]
              }
            },
            {
              $addFields: {
                sender: { $arrayElemAt: ['$sender', 0] },
                replyToMessage: { $arrayElemAt: ['$replyToMessage', 0] }
              }
            }
          ],
          totalCount: [
            { $count: 'count' }
          ]
        }
      }
    ];

    const [result] = await collection.aggregate(pipeline).toArray();
    const total = result.totalCount[0]?.count || 0;
    const pages = Math.ceil(total / limit);

    return {
      messages: result.messages.reverse(),
      total,
      page,
      pages
    };
  }

  static async markAsDelivered(messageId: string, userId: string): Promise<boolean> {
    const collection = database.getCollection<Message>('messages');
    
    const result = await collection.updateOne(
      {
        _id: new ObjectId(messageId),
        deliveredTo: { $ne: new ObjectId(userId) }
      },
      {
        $push: { deliveredTo: new ObjectId(userId) },
        $set: { updatedAt: new Date() }
      }
    );

    return result.modifiedCount > 0;
  }

  static async markAsRead(messageId: string, userId: string): Promise<boolean> {
    const collection = database.getCollection<Message>('messages');
    
    const readReceipt: ReadReceipt = {
      userId: new ObjectId(userId),
      readAt: new Date()
    };

    const result = await collection.updateOne(
      {
        _id: new ObjectId(messageId),
        'readBy.userId': { $ne: new ObjectId(userId) }
      },
      {
        $push: { readBy: readReceipt },
        $set: { updatedAt: new Date() }
      }
    );

    return result.modifiedCount > 0;
  }

  static async editMessage(messageId: string, senderId: string, newContent: string): Promise<boolean> {
    const collection = database.getCollection<Message>('messages');
    
    const result = await collection.updateOne(
      {
        _id: new ObjectId(messageId),
        senderId: new ObjectId(senderId)
      },
      {
        $set: {
          content: newContent,
          isEdited: true,
          editedAt: new Date(),
          updatedAt: new Date()
        }
      }
    );

    return result.modifiedCount > 0;
  }

  static async deleteMessage(messageId: string, senderId: string): Promise<boolean> {
    const collection = database.getCollection<Message>('messages');
    
    const result = await collection.deleteOne({
      _id: new ObjectId(messageId),
      senderId: new ObjectId(senderId)
    });

    return result.deletedCount > 0;
  }

  static async getUnreadMessagesCount(roomId: string, userId: string): Promise<number> {
    const collection = database.getCollection<Message>('messages');
    
    const count = await collection.countDocuments({
      roomId: new ObjectId(roomId),
      senderId: { $ne: new ObjectId(userId) },
      'readBy.userId': { $ne: new ObjectId(userId) }
    });

    return count;
  }
}