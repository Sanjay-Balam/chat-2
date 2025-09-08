import bcrypt from 'bcryptjs';
import { JWTUtils } from '@/utils/jwt';
import { LoginRequest, RegisterRequest, AuthPayload } from '@/types';
import User from '@/models/User';

export class UserController {
  static async register(userData: RegisterRequest): Promise<{ user: any, token: string }> {
    const existingUser = await User.findOne({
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

    const user = await User.create({
      username: userData.username,
      email: userData.email,
      password: hashedPassword,
      isOnline: true,
      lastSeen: new Date()
    });

    const authPayload: AuthPayload = {
      userId: user._id.toString(),
      username: user.username,
      email: user.email
    };

    const token = JWTUtils.generateToken(authPayload);

    const userObj = user.toJSON();
    return {
      user: userObj,
      token
    };
  }

  static async login(loginData: LoginRequest): Promise<{ user: any, token: string }> {
    const user = await User.findOne({ email: loginData.email }).select('+password');
    if (!user) {
      throw new Error('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(loginData.password, user.password);
    if (!isPasswordValid) {
      throw new Error('Invalid credentials');
    }

    user.isOnline = true;
    user.lastSeen = new Date();
    await user.save();

    const authPayload: AuthPayload = {
      userId: user._id.toString(),
      username: user.username,
      email: user.email
    };

    const token = JWTUtils.generateToken(authPayload);

    const userObj = user.toJSON();
    return {
      user: userObj,
      token
    };
  }

  static async getUserById(userId: string): Promise<any | null> {
    const user = await User.findById(userId);
    return user ? user.toJSON() : null;
  }

  static async searchUsers(query: string, currentUserId: string, limit = 10): Promise<any[]> {
    const users = await User
      .find({
        _id: { $ne: currentUserId },
        $or: [
          { username: { $regex: query, $options: 'i' } },
          { email: { $regex: query, $options: 'i' } }
        ]
      })
      .limit(limit);

    return users.map(user => user.toJSON());
  }

  static async updateUserStatus(userId: string, isOnline: boolean): Promise<boolean> {
    const updateData: any = {
      isOnline
    };

    if (!isOnline) {
      updateData.lastSeen = new Date();
    }

    const result = await User.updateOne(
      { _id: userId },
      { $set: updateData }
    );

    return result.modifiedCount > 0;
  }

  static async updateProfile(userId: string, updateData: {
    username?: string;
    avatar?: string;
  }): Promise<boolean> {
    if (updateData.username) {
      const existingUser = await User.findOne({
        username: updateData.username,
        _id: { $ne: userId }
      });

      if (existingUser) {
        throw new Error('Username already taken');
      }
    }

    const result = await User.updateOne(
      { _id: userId },
      { $set: updateData }
    );

    return result.modifiedCount > 0;
  }

  static async getUsersById(userIds: string[]): Promise<any[]> {
    const users = await User
      .find({ _id: { $in: userIds } });

    return users.map(user => user.toJSON());
  }
}