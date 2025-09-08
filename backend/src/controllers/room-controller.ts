import { ObjectId } from 'mongodb';
import { database } from '@/utils/database';
import { Room } from '@/types';

export class RoomController {
  static async createRoom(roomData: {
    name?: string;
    type: 'direct' | 'group';
    participantIds: string[];
    createdBy: string;
  }): Promise<Room> {
    const collection = database.getCollection<Room>('rooms');

    if (roomData.type === 'direct' && roomData.participantIds.length !== 2) {
      throw new Error('Direct rooms must have exactly 2 participants');
    }

    const existingRoom = await this.findExistingDirectRoom(roomData.participantIds);
    if (roomData.type === 'direct' && existingRoom) {
      return existingRoom;
    }

    const room: Room = {
      name: roomData.name,
      type: roomData.type,
      participants: roomData.participantIds.map(id => new ObjectId(id)),
      adminIds: [new ObjectId(roomData.createdBy)],
      lastActivity: new Date(),
      createdBy: new ObjectId(roomData.createdBy),
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await collection.insertOne(room);
    room._id = result.insertedId;

    return room;
  }

  static async findExistingDirectRoom(participantIds: string[]): Promise<Room | null> {
    const collection = database.getCollection<Room>('rooms');
    
    const room = await collection.findOne({
      type: 'direct',
      participants: {
        $all: participantIds.map(id => new ObjectId(id)),
        $size: 2
      }
    });

    return room;
  }

  static async getUserRooms(userId: string): Promise<Room[]> {
    const collection = database.getCollection<Room>('rooms');
    
    const pipeline = [
      {
        $match: {
          participants: new ObjectId(userId)
        }
      },
      {
        $sort: { lastActivity: -1 }
      },
      {
        $lookup: {
          from: 'users',
          localField: 'participants',
          foreignField: '_id',
          as: 'participantDetails',
          pipeline: [
            { $project: { username: 1, avatar: 1, isOnline: 1, lastSeen: 1 } }
          ]
        }
      },
      {
        $lookup: {
          from: 'messages',
          localField: 'lastMessage',
          foreignField: '_id',
          as: 'lastMessageDetails'
        }
      },
      {
        $addFields: {
          lastMessageDetails: { $arrayElemAt: ['$lastMessageDetails', 0] }
        }
      }
    ];

    const rooms = await collection.aggregate(pipeline).toArray();
    return rooms as Room[];
  }

  static async getRoomById(roomId: string): Promise<Room | null> {
    const collection = database.getCollection<Room>('rooms');
    
    const pipeline = [
      {
        $match: { _id: new ObjectId(roomId) }
      },
      {
        $lookup: {
          from: 'users',
          localField: 'participants',
          foreignField: '_id',
          as: 'participantDetails',
          pipeline: [
            { $project: { username: 1, avatar: 1, isOnline: 1, lastSeen: 1 } }
          ]
        }
      }
    ];

    const [room] = await collection.aggregate(pipeline).toArray();
    return room as Room || null;
  }

  static async addParticipant(roomId: string, userId: string, addedBy: string): Promise<boolean> {
    const collection = database.getCollection<Room>('rooms');
    
    const room = await collection.findOne({ _id: new ObjectId(roomId) });
    if (!room) return false;

    if (room.type === 'direct') {
      throw new Error('Cannot add participants to direct rooms');
    }

    if (!room.adminIds.some(adminId => adminId.toString() === addedBy)) {
      throw new Error('Only admins can add participants');
    }

    const result = await collection.updateOne(
      {
        _id: new ObjectId(roomId),
        participants: { $ne: new ObjectId(userId) }
      },
      {
        $push: { participants: new ObjectId(userId) },
        $set: {
          lastActivity: new Date(),
          updatedAt: new Date()
        }
      }
    );

    return result.modifiedCount > 0;
  }

  static async removeParticipant(roomId: string, userId: string, removedBy: string): Promise<boolean> {
    const collection = database.getCollection<Room>('rooms');
    
    const room = await collection.findOne({ _id: new ObjectId(roomId) });
    if (!room) return false;

    if (room.type === 'direct') {
      throw new Error('Cannot remove participants from direct rooms');
    }

    const isAdmin = room.adminIds.some(adminId => adminId.toString() === removedBy);
    const isSelfRemoval = userId === removedBy;

    if (!isAdmin && !isSelfRemoval) {
      throw new Error('Only admins can remove participants, or users can remove themselves');
    }

    const result = await collection.updateOne(
      { _id: new ObjectId(roomId) },
      {
        $pull: {
          participants: new ObjectId(userId),
          adminIds: new ObjectId(userId)
        },
        $set: {
          lastActivity: new Date(),
          updatedAt: new Date()
        }
      }
    );

    return result.modifiedCount > 0;
  }

  static async updateRoomName(roomId: string, newName: string, updatedBy: string): Promise<boolean> {
    const collection = database.getCollection<Room>('rooms');
    
    const room = await collection.findOne({ _id: new ObjectId(roomId) });
    if (!room) return false;

    if (room.type === 'direct') {
      throw new Error('Cannot rename direct rooms');
    }

    if (!room.adminIds.some(adminId => adminId.toString() === updatedBy)) {
      throw new Error('Only admins can update room name');
    }

    const result = await collection.updateOne(
      { _id: new ObjectId(roomId) },
      {
        $set: {
          name: newName,
          updatedAt: new Date()
        }
      }
    );

    return result.modifiedCount > 0;
  }

  static async makeAdmin(roomId: string, userId: string, promotedBy: string): Promise<boolean> {
    const collection = database.getCollection<Room>('rooms');
    
    const room = await collection.findOne({ _id: new ObjectId(roomId) });
    if (!room) return false;

    if (!room.adminIds.some(adminId => adminId.toString() === promotedBy)) {
      throw new Error('Only admins can promote other users');
    }

    const result = await collection.updateOne(
      {
        _id: new ObjectId(roomId),
        participants: new ObjectId(userId),
        adminIds: { $ne: new ObjectId(userId) }
      },
      {
        $push: { adminIds: new ObjectId(userId) },
        $set: { updatedAt: new Date() }
      }
    );

    return result.modifiedCount > 0;
  }

  static async isUserInRoom(roomId: string, userId: string): Promise<boolean> {
    const collection = database.getCollection<Room>('rooms');
    
    const room = await collection.findOne({
      _id: new ObjectId(roomId),
      participants: new ObjectId(userId)
    });

    return room !== null;
  }
}