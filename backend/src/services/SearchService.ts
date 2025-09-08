import mongoose from 'mongoose';
import UserModel from '../models/User';
import RoomModel from '../models/Room';
import MessageModel from '../models/Message';

// Model Map for the chat application
const modelMap: { [key: string]: mongoose.Model<any> } = {
  Users: UserModel,
  Rooms: RoomModel,
  Messages: MessageModel
};

// Custom Error Classes
class NotFoundError extends Error {
  status: number;
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
    this.status = 404;
  }
}

class ValidationError extends Error {
  status: number;
  details: any;
  constructor(message: string, details?: any) {
    super(message);
    this.name = "ValidationError";
    this.status = 400;
    this.details = details;
  }
}

// Cache for database connections
const dbConnections: { [dbName: string]: mongoose.Connection } = {};

// Helper to get or create a connection for a database
export async function getDbConnection(dbName: string): Promise<mongoose.Connection> {
  if (dbConnections[dbName]) return dbConnections[dbName];
  
  const uri = process.env.MONGODB_URI || "mongodb://localhost:27017/whatsapp-chat";
  
  // Connect to the main server, then useDb for the specific database
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(uri);
  }
  
  const conn = mongoose.connection.useDb(dbName, { useCache: true });
  dbConnections[dbName] = conn;
  return conn;
}

// Helper to get a model for a specific connection
export function getModel(conn: mongoose.Connection, tableName: string) {
  const schema = modelMap[tableName]?.schema;
  if (!schema) throw new NotFoundError(`No schema for table: ${tableName}`);
  
  // Register model on this connection if not already
  return conn.models[tableName] || conn.model(tableName, schema, tableName);
}

// Helper function to convert strings to ObjectIds and Dates based on schema
function convertStringsToObjectIdsAndDates(obj: any, schema: mongoose.Schema<any>) {
  if (!obj || typeof obj !== "object") return obj;

  for (const key of Object.keys(obj)) {
    const schemaType = schema.path(key);

    // Handle direct ObjectId fields
    if (
      schemaType &&
      (schemaType.instance === "ObjectID" || schemaType.instance === "ObjectId")
    ) {
      if (typeof obj[key] === "string" && mongoose.Types.ObjectId.isValid(obj[key])) {
        obj[key] = new mongoose.Types.ObjectId(obj[key]);
      }
      if (Array.isArray(obj[key])) {
        obj[key] = obj[key].map((v: any) =>
          typeof v === "string" && mongoose.Types.ObjectId.isValid(v)
            ? new mongoose.Types.ObjectId(v)
            : v
        );
      }
    }
    // Handle arrays of ObjectIds
    else if (
      schemaType &&
      schemaType.instance === "Array" &&
      // @ts-ignore
      schemaType.caster &&
      // @ts-ignore
      (schemaType.caster.instance === "ObjectID" || schemaType.caster.instance === "ObjectId")
    ) {
      if (obj[key] && typeof obj[key] === "object") {
        for (const op of ["$in", "$all", "$nin", "$or", "$and"]) {
          if (obj[key][op] && Array.isArray(obj[key][op])) {
            obj[key][op] = obj[key][op].map((v: any) =>
              typeof v === "string" && mongoose.Types.ObjectId.isValid(v)
                ? new mongoose.Types.ObjectId(v)
                : v
            );
          }
        }
      }
    }
    // Handle Date fields
    else if (schemaType && schemaType.instance === "Date") {
      // If the value is a string, convert to Date
      if (typeof obj[key] === "string") {
        obj[key] = new Date(obj[key]);
      }
      // If the value is an object with $gte/$lte/$gt/$lt, convert those
      if (typeof obj[key] === "object" && obj[key] !== null) {
        for (const op of ["$gte", "$lte", "$gt", "$lt", "$eq", "$ne"]) {
          if (obj[key][op] && typeof obj[key][op] === "string") {
            obj[key][op] = new Date(obj[key][op]);
          }
        }
      }
    }
    // Recursively handle nested objects
    else if (typeof obj[key] === "object" && obj[key] !== null) {
      obj[key] = convertStringsToObjectIdsAndDates(obj[key], schema);
    }
  }
  return obj;
}

const searchService = {
  // Create a new resource (user, room, or message)
  createResource: async (database: string, tableName: string, body: any) => {
    try {
      const conn = await getDbConnection(database);
      const Model = getModel(conn, tableName);
      
      // Convert string ObjectIds to MongoDB ObjectIds before creating the document
      const convertedBody = convertStringsToObjectIdsAndDates(body, Model.schema);
      
      const doc = new Model(convertedBody);
      const result = await doc.save();
      return { success: true, data: result };
    } catch (error: any) {
      if (error.name === "ValidationError") {
        return {
          success: false,
          error: "Validation failed",
          details: error.errors || error.message
        };
      }
      if (error instanceof NotFoundError) {
        return { success: false, error: error.message, status: error.status };
      }
      return { success: false, error: error.message || "Failed to create resource" };
    }
  },

  // Advanced search with aggregation pipeline and pagination
  searchResource: async (
    database: string,
    tableName: string,
    queryBody: any = {},
    options?: { page?: number; pageSize?: number }
  ) => {
    try {
      // 1. Get the connection and model
      const conn = await getDbConnection(database);
      const Model = getModel(conn, tableName);

      // 2. Extract options from queryBody or options param
      const {
        filter = {},
        sort = { _id: -1 },
        project,
        lookups,
        unwind,
        addFields,
        customStages,
        facet,
        ...rest
      } = queryBody;

      // Convert string ObjectIds in filter to real ObjectIds
      const convertedFilter = convertStringsToObjectIdsAndDates({ ...filter }, Model.schema);

      // Pagination
      const page = options?.page || rest.page || 1;
      const pageSize = options?.pageSize || rest.pageSize || 20;
      const skip = (page - 1) * pageSize;

      // 3. Build the aggregation pipeline dynamically
      const pipeline: any[] = [];

      // $match
      if (convertedFilter && Object.keys(convertedFilter).length > 0) {
        pipeline.push({ $match: convertedFilter });
      }

      // $addFields
      if (addFields) {
        pipeline.push({ $addFields: addFields });
      }

      // $lookup (array of lookups)
      if (Array.isArray(lookups)) {
        for (const lookup of lookups) {
          pipeline.push({ $lookup: lookup });
        }
      }

      // $unwind
      if (unwind) {
        // unwind can be a string or an array of strings
        if (Array.isArray(unwind)) {
          unwind.forEach(u => pipeline.push({ $unwind: u }));
        } else {
          pipeline.push({ $unwind: unwind });
        }
      }

      // $sort
      if (sort) {
        pipeline.push({ $sort: sort });
      }

      // $project
      if (project) {
        pipeline.push({ $project: project });
      }

      // Custom stages (for advanced users)
      if (Array.isArray(customStages)) {
        pipeline.push(...customStages);
      }

      // $facet for pagination and total count
      pipeline.push({
        $facet: {
          data: [
            { $skip: skip },
            { $limit: pageSize }
          ],
          total: [
            { $count: "count" }
          ]
        }
      });

      // 4. Run the aggregation
      const [result] = await Model.aggregate(pipeline);

      // 5. Extract results and total count
      const data = result.data;
      const total = result.total.length > 0 ? result.total[0].count : 0;
      const totalPages = Math.ceil(total / pageSize);

      // 6. Return paginated response
      return {
        success: true,
        data,
        pagination: {
          page,
          pageSize,
          total,
          totalPages
        }
      };
    } catch (error: any) {
      if (error instanceof NotFoundError) {
        return { success: false, error: error.message, status: error.status };
      }
      return { success: false, error: error.message || "Failed to search resource" };
    }
  },

  // Get a single resource by ID
  getResource: async (database: string, tableName: string, params: any) => {
    try {
      const conn = await getDbConnection(database);
      const Model = getModel(conn, tableName);
      
      // Support both _id and custom id field
      const query = params.id ? 
        (mongoose.Types.ObjectId.isValid(params.id) ? 
          { _id: params.id } : 
          { id: params.id }) :
        params;
      
      const result = await Model.findOne(query).lean();
      if (!result) throw new NotFoundError(`Resource not found with id: ${params.id}`);
      return { success: true, data: result };
    } catch (error: any) {
      if (error instanceof NotFoundError) {
        return { success: false, error: error.message, status: error.status };
      }
      return { success: false, error: error.message || "Failed to get resource" };
    }
  },

  // Delete a resource by ID
  deleteResource: async (database: string, tableName: string, params: any) => {
    try {
      const conn = await getDbConnection(database);
      const Model = getModel(conn, tableName);
      
      // Support both _id and custom id field
      const query = params.id ? 
        (mongoose.Types.ObjectId.isValid(params.id) ? 
          { _id: params.id } : 
          { id: params.id }) :
        params;
      
      const result = await Model.findOneAndDelete(query);
      if (!result) throw new NotFoundError(`Resource not found with id: ${params.id}`);
      return { success: true, data: result };
    } catch (error: any) {
      if (error instanceof NotFoundError) {
        return { success: false, error: error.message, status: error.status };
      }
      return { success: false, error: error.message || "Failed to delete resource" };
    }
  },

  // Update a resource by ID
  updateResource: async (database: string, tableName: string, params: any, body: any) => {
    try {
      const conn = await getDbConnection(database);
      const Model = getModel(conn, tableName);
      
      // Convert string ObjectIds to MongoDB ObjectIds before updating
      const convertedBody = convertStringsToObjectIdsAndDates(body, Model.schema);
      
      // Support both _id and custom id field
      const query = params.id ? 
        (mongoose.Types.ObjectId.isValid(params.id) ? 
          { _id: params.id } : 
          { id: params.id }) :
        params;
      
      const result = await Model.findOneAndUpdate(
        query, 
        { $set: convertedBody }, 
        { new: true, runValidators: true }
      );
      
      if (!result) throw new NotFoundError(`Resource not found with id: ${params.id}`);
      return { success: true, data: result };
    } catch (error: any) {
      if (error.name === "ValidationError") {
        return {
          success: false,
          error: "Validation failed",
          details: error.errors || error.message
        };
      }
      if (error instanceof NotFoundError) {
        return { success: false, error: error.message, status: error.status };
      }
      return { success: false, error: error.message || "Failed to update resource" };
    }
  },

  // Direct aggregation pipeline execution
  directAggregation: async (database: string, tableName: string, pipelineBody: any[]) => {
    try {
      // 1. Get the connection and model
      const conn = await getDbConnection(database);
      const Model = getModel(conn, tableName);
      
      // 2. Process each pipeline stage to convert string ObjectIds to real ObjectIds
      const processedPipeline = pipelineBody.map(stage => {
        // Process each stage object
        const processedStage: any = {};
        for (const [key, value] of Object.entries(stage)) {
          processedStage[key] = convertStringsToObjectIdsAndDates(value, Model.schema);
        }
        return processedStage;
      });
      
      // 3. Run the aggregation directly with the processed pipeline
      const result = await Model.aggregate(processedPipeline);
      
      // 4. Return the raw result
      return {
        success: true,
        data: result
      };
    } catch (error: any) {
      if (error instanceof NotFoundError) {
        return { success: false, error: error.message, status: error.status };
      }
      return { 
        success: false, 
        error: error.message || "Failed to execute direct aggregation",
        stack: error.stack
      };
    }
  },

  // Chat-specific: Get messages with sender and reply details
  getMessagesWithDetails: async (database: string, roomId: string, options?: { page?: number; pageSize?: number }) => {
    try {
      const conn = await getDbConnection(database);
      const MessageModel = getModel(conn, "Messages");
      
      const page = options?.page || 1;
      const pageSize = options?.pageSize || 50;
      const skip = (page - 1) * pageSize;
      
      const queryValue = mongoose.Types.ObjectId.isValid(roomId) ? 
        new mongoose.Types.ObjectId(roomId) : 
        roomId;
      
      const pipeline = [
        { $match: { roomId: queryValue } },
        { $sort: { createdAt: -1 } },
        {
          $lookup: {
            from: 'Users',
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
            from: 'Messages',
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
        },
        {
          $facet: {
            data: [
              { $skip: skip },
              { $limit: pageSize }
            ],
            total: [
              { $count: "count" }
            ]
          }
        }
      ];
      
      const [result] = await MessageModel.aggregate(pipeline);
      const total = result.total.length > 0 ? result.total[0].count : 0;
      const totalPages = Math.ceil(total / pageSize);
      
      return {
        success: true,
        data: result.data.reverse(),
        pagination: {
          page,
          pageSize,
          total,
          totalPages
        }
      };
    } catch (error: any) {
      return { success: false, error: error.message || "Failed to get messages with details" };
    }
  },

  // Chat-specific: Get user's rooms with participant details
  getUserRoomsWithDetails: async (database: string, userId: string, options?: { page?: number; pageSize?: number }) => {
    try {
      const conn = await getDbConnection(database);
      const RoomModel = getModel(conn, "Rooms");
      
      const page = options?.page || 1;
      const pageSize = options?.pageSize || 20;
      const skip = (page - 1) * pageSize;
      
      const queryValue = mongoose.Types.ObjectId.isValid(userId) ? 
        new mongoose.Types.ObjectId(userId) : 
        userId;
      
      const pipeline = [
        { $match: { participants: queryValue } },
        { $sort: { lastActivity: -1 } },
        {
          $lookup: {
            from: 'Users',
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
            from: 'Messages',
            localField: 'lastMessage',
            foreignField: '_id',
            as: 'lastMessageDetails'
          }
        },
        {
          $addFields: {
            lastMessageDetails: { $arrayElemAt: ['$lastMessageDetails', 0] }
          }
        },
        {
          $facet: {
            data: [
              { $skip: skip },
              { $limit: pageSize }
            ],
            total: [
              { $count: "count" }
            ]
          }
        }
      ];
      
      const [result] = await RoomModel.aggregate(pipeline);
      const total = result.total.length > 0 ? result.total[0].count : 0;
      const totalPages = Math.ceil(total / pageSize);
      
      return {
        success: true,
        data: result.data,
        pagination: {
          page,
          pageSize,
          total,
          totalPages
        }
      };
    } catch (error: any) {
      return { success: false, error: error.message || "Failed to get user rooms with details" };
    }
  },

  // Chat-specific: Advanced chat analytics
  getChatAnalytics: async (database: string, dateRange?: { start: Date; end: Date }) => {
    try {
      const conn = await getDbConnection(database);
      const MessageModel = getModel(conn, "Messages");
      const RoomModel = getModel(conn, "Rooms");
      const UserModel = getModel(conn, "Users");
      
      // Build match condition based on date range
      const matchCondition: any = {};
      if (dateRange) {
        matchCondition.createdAt = {
          $gte: dateRange.start,
          $lte: dateRange.end
        };
      }
      
      const [messageStats, roomStats, userStats] = await Promise.all([
        // Message analytics
        MessageModel.aggregate([
          ...(Object.keys(matchCondition).length > 0 ? [{ $match: matchCondition }] : []),
          {
            $facet: {
              // Messages by type
              messagesByType: [
                {
                  $group: {
                    _id: '$messageType',
                    count: { $sum: 1 }
                  }
                }
              ],
              // Most active users
              mostActiveUsers: [
                {
                  $group: {
                    _id: '$senderId',
                    messageCount: { $sum: 1 }
                  }
                },
                { $sort: { messageCount: -1 } },
                { $limit: 10 },
                {
                  $lookup: {
                    from: 'Users',
                    localField: '_id',
                    foreignField: '_id',
                    as: 'userInfo'
                  }
                },
                {
                  $addFields: {
                    userInfo: { $arrayElemAt: ['$userInfo', 0] }
                  }
                }
              ],
              // Daily message trends
              dailyTrends: [
                {
                  $group: {
                    _id: {
                      year: { $year: '$createdAt' },
                      month: { $month: '$createdAt' },
                      day: { $dayOfMonth: '$createdAt' }
                    },
                    messageCount: { $sum: 1 }
                  }
                },
                { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
              ],
              // Overall message stats
              overallStats: [
                {
                  $group: {
                    _id: null,
                    totalMessages: { $sum: 1 },
                    editedMessages: { $sum: { $cond: ['$isEdited', 1, 0] } }
                  }
                }
              ]
            }
          }
        ]),
        
        // Room analytics
        RoomModel.aggregate([
          {
            $facet: {
              roomsByType: [
                {
                  $group: {
                    _id: '$type',
                    count: { $sum: 1 }
                  }
                }
              ],
              mostActiveRooms: [
                {
                  $lookup: {
                    from: 'Messages',
                    localField: '_id',
                    foreignField: 'roomId',
                    as: 'messages'
                  }
                },
                {
                  $addFields: {
                    messageCount: { $size: '$messages' }
                  }
                },
                { $sort: { messageCount: -1 } },
                { $limit: 10 },
                {
                  $project: {
                    name: 1,
                    type: 1,
                    messageCount: 1,
                    participants: { $size: '$participants' }
                  }
                }
              ]
            }
          }
        ]),
        
        // User analytics
        UserModel.aggregate([
          {
            $facet: {
              onlineUsers: [
                {
                  $group: {
                    _id: '$isOnline',
                    count: { $sum: 1 }
                  }
                }
              ],
              totalUsers: [
                {
                  $group: {
                    _id: null,
                    count: { $sum: 1 }
                  }
                }
              ]
            }
          }
        ])
      ]);
      
      return {
        success: true,
        data: {
          messages: messageStats[0],
          rooms: roomStats[0], 
          users: userStats[0]
        }
      };
    } catch (error: any) {
      return { 
        success: false, 
        error: error.message || "Failed to get chat analytics"
      };
    }
  }
};

export default searchService;