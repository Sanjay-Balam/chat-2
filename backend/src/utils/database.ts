import { MongoClient, Db, Collection } from 'mongodb';

class DatabaseConnection {
  private client: MongoClient | null = null;
  private db: Db | null = null;

  async connect(uri: string = process.env.MONGODB_URI || 'mongodb://localhost:27017/whatsapp-chat'): Promise<Db> {
    try {
      this.client = new MongoClient(uri);
      await this.client.connect();
      this.db = this.client.db();
      
      await this.createIndexes();
      console.log('Connected to MongoDB successfully');
      return this.db;
    } catch (error) {
      console.error('MongoDB connection error:', error);
      throw error;
    }
  }

  private async createIndexes(): Promise<void> {
    if (!this.db) return;

    await this.db.collection('messages').createIndexes([
      { key: { roomId: 1, createdAt: -1 } },
      { key: { senderId: 1 } },
      { key: { createdAt: -1 } }
    ]);

    await this.db.collection('rooms').createIndexes([
      { key: { participants: 1 } },
      { key: { type: 1 } },
      { key: { lastActivity: -1 } }
    ]);

    await this.db.collection('users').createIndexes([
      { key: { email: 1 }, unique: true },
      { key: { username: 1 }, unique: true }
    ]);
  }

  getDatabase(): Db {
    if (!this.db) {
      throw new Error('Database not connected. Call connect() first.');
    }
    return this.db;
  }

  getCollection<T = any>(name: string): Collection<T> {
    return this.getDatabase().collection<T>(name);
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.close();
      this.client = null;
      this.db = null;
      console.log('Disconnected from MongoDB');
    }
  }
}

export const database = new DatabaseConnection();