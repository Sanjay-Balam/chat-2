import Room from '@/models/Room';

export class RoomController {
  static async createRoom(roomData: {
    name?: string;
    type: 'direct' | 'group';
    participantIds: string[];
    createdBy: string;
  }): Promise<any> {
    if (roomData.type === 'direct' && roomData.participantIds.length !== 2) {
      throw new Error('Direct rooms must have exactly 2 participants');
    }

    const existingRoom = await this.findExistingDirectRoom(roomData.participantIds);
    if (roomData.type === 'direct' && existingRoom) {
      return existingRoom.toJSON();
    }

    const room = await Room.create({
      name: roomData.name,
      type: roomData.type,
      participants: roomData.participantIds,
      adminIds: [roomData.createdBy],
      lastActivity: new Date(),
      createdBy: roomData.createdBy
    });

    return room.toJSON();
  }

  static async findExistingDirectRoom(participantIds: string[]): Promise<any | null> {
    const room = await Room.findOne({
      type: 'direct',
      participants: {
        $all: participantIds,
        $size: 2
      }
    });

    return room;
  }

  static async getUserRooms(userId: string): Promise<any[]> {
    const rooms = await Room
      .find({ participants: userId })
      .populate({
        path: 'participants',
        select: 'username avatar isOnline lastSeen'
      })
      .populate({
        path: 'lastMessage'
      })
      .sort({ lastActivity: -1 });

    return rooms.map(room => room.toJSON());
  }

  static async getRoomById(roomId: string): Promise<any | null> {
    const room = await Room
      .findById(roomId)
      .populate({
        path: 'participants',
        select: 'username avatar isOnline lastSeen'
      });

    return room ? room.toJSON() : null;
  }

  static async addParticipant(roomId: string, userId: string, addedBy: string): Promise<boolean> {
    const room = await Room.findById(roomId);
    if (!room) return false;

    if (room.type === 'direct') {
      throw new Error('Cannot add participants to direct rooms');
    }

    if (!room.adminIds.some(adminId => adminId.toString() === addedBy)) {
      throw new Error('Only admins can add participants');
    }

    const result = await Room.updateOne(
      {
        _id: roomId,
        participants: { $ne: userId }
      },
      {
        $push: { participants: userId },
        $set: {
          lastActivity: new Date()
        }
      }
    );

    return result.modifiedCount > 0;
  }

  static async removeParticipant(roomId: string, userId: string, removedBy: string): Promise<boolean> {
    const room = await Room.findById(roomId);
    if (!room) return false;

    if (room.type === 'direct') {
      throw new Error('Cannot remove participants from direct rooms');
    }

    const isAdmin = room.adminIds.some(adminId => adminId.toString() === removedBy);
    const isSelfRemoval = userId === removedBy;

    if (!isAdmin && !isSelfRemoval) {
      throw new Error('Only admins can remove participants, or users can remove themselves');
    }

    const result = await Room.updateOne(
      { _id: roomId },
      {
        $pull: {
          participants: userId,
          adminIds: userId
        },
        $set: {
          lastActivity: new Date()
        }
      }
    );

    return result.modifiedCount > 0;
  }

  static async updateRoomName(roomId: string, newName: string, updatedBy: string): Promise<boolean> {
    const room = await Room.findById(roomId);
    if (!room) return false;

    if (room.type === 'direct') {
      throw new Error('Cannot rename direct rooms');
    }

    if (!room.adminIds.some(adminId => adminId.toString() === updatedBy)) {
      throw new Error('Only admins can update room name');
    }

    const result = await Room.updateOne(
      { _id: roomId },
      {
        $set: {
          name: newName
        }
      }
    );

    return result.modifiedCount > 0;
  }

  static async makeAdmin(roomId: string, userId: string, promotedBy: string): Promise<boolean> {
    const room = await Room.findById(roomId);
    if (!room) return false;

    if (!room.adminIds.some(adminId => adminId.toString() === promotedBy)) {
      throw new Error('Only admins can promote other users');
    }

    const result = await Room.updateOne(
      {
        _id: roomId,
        participants: userId,
        adminIds: { $ne: userId }
      },
      {
        $push: { adminIds: userId }
      }
    );

    return result.modifiedCount > 0;
  }

  static async isUserInRoom(roomId: string, userId: string): Promise<boolean> {
    const room = await Room.findOne({
      _id: roomId,
      participants: userId
    });

    return room !== null;
  }
}