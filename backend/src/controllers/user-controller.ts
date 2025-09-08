import { ObjectId } from 'mongodb';
import bcrypt from 'bcryptjs';
import { database } from '@/utils/database';
import { JWTUtils } from '@/utils/jwt';
import { User, LoginRequest, RegisterRequest, AuthPayload } from '@/types';

export class UserController {
  static async register(userData: RegisterRequest): Promise<{ user: Omit<User, 'password'>, token: string }> {
    const collection = database.getCollection<User>('users');

    const existingUser = await collection.findOne({
      $or: [
        { email: userData.email },
        { username: userData.username }
      ]
    });

    if (existingUser) {
      if (existingUser.email === userData.email) {
        throw new Error('Email already registered');
      }
      throw new Error('Username already taken');
    }

    const hashedPassword = await bcrypt.hash(userData.password, 12);

    const user: User = {
      username: userData.username,
      email: userData.email,
      password: hashedPassword,
      isOnline: true,
      lastSeen: new Date(),
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await collection.insertOne(user);
    user._id = result.insertedId;

    const authPayload: AuthPayload = {
      userId: user._id.toString(),
      username: user.username,
      email: user.email
    };

    const token = JWTUtils.generateToken(authPayload);

    const { password, ...userWithoutPassword } = user;
    return {
      user: userWithoutPassword,
      token
    };
  }

  static async login(loginData: LoginRequest): Promise<{ user: Omit<User, 'password'>, token: string }> {
    const collection = database.getCollection<User>('users');

    const user = await collection.findOne({ email: loginData.email });
    if (!user) {
      throw new Error('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(loginData.password, user.password);
    if (!isPasswordValid) {
      throw new Error('Invalid credentials');
    }

    await collection.updateOne(
      { _id: user._id },
      {
        $set: {
          isOnline: true,
          lastSeen: new Date(),
          updatedAt: new Date()
        }
      }
    );

    const authPayload: AuthPayload = {
      userId: user._id!.toString(),
      username: user.username,
      email: user.email
    };

    const token = JWTUtils.generateToken(authPayload);

    const { password, ...userWithoutPassword } = user;
    return {
      user: userWithoutPassword,
      token
    };
  }

  static async getUserById(userId: string): Promise<Omit<User, 'password'> | null> {
    const collection = database.getCollection<User>('users');
    
    const user = await collection.findOne(
      { _id: new ObjectId(userId) },
      { projection: { password: 0 } }
    );

    return user as Omit<User, 'password'> | null;
  }

  static async searchUsers(query: string, currentUserId: string, limit = 10): Promise<Omit<User, 'password'>[]> {
    const collection = database.getCollection<User>('users');
    
    const users = await collection
      .find(
        {
          _id: { $ne: new ObjectId(currentUserId) },
          $or: [
            { username: { $regex: query, $options: 'i' } },
            { email: { $regex: query, $options: 'i' } }
          ]
        },
        {
          projection: { password: 0 },
          limit
        }
      )
      .toArray();

    return users as Omit<User, 'password'>[];
  }

  static async updateUserStatus(userId: string, isOnline: boolean): Promise<boolean> {
    const collection = database.getCollection<User>('users');
    
    const updateData: Partial<User> = {
      isOnline,
      updatedAt: new Date()
    };

    if (!isOnline) {
      updateData.lastSeen = new Date();
    }

    const result = await collection.updateOne(
      { _id: new ObjectId(userId) },
      { $set: updateData }
    );

    return result.modifiedCount > 0;
  }

  static async updateProfile(userId: string, updateData: {
    username?: string;
    avatar?: string;
  }): Promise<boolean> {
    const collection = database.getCollection<User>('users');

    if (updateData.username) {
      const existingUser = await collection.findOne({
        username: updateData.username,
        _id: { $ne: new ObjectId(userId) }
      });

      if (existingUser) {
        throw new Error('Username already taken');
      }
    }

    const result = await collection.updateOne(
      { _id: new ObjectId(userId) },
      {
        $set: {
          ...updateData,
          updatedAt: new Date()
        }
      }
    );

    return result.modifiedCount > 0;
  }

  static async getUsersById(userIds: string[]): Promise<Omit<User, 'password'>[]> {
    const collection = database.getCollection<User>('users');
    
    const users = await collection
      .find(
        { _id: { $in: userIds.map(id => new ObjectId(id)) } },
        { projection: { password: 0 } }
      )
      .toArray();

    return users as Omit<User, 'password'>[];
  }
}