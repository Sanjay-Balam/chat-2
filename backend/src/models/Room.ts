import mongoose, { Schema, Document, type InferSchemaType } from 'mongoose';

const RoomSchema = new Schema({
  name: {
    type: String,
    trim: true,
    maxlength: 100
  },
  type: {
    type: String,
    required: true,
    enum: ['direct', 'group'],
    default: 'direct'
  },
  participants: [{
    type: Schema.Types.ObjectId,
    ref: 'Users',
    required: true
  }],
  adminIds: [{
    type: Schema.Types.ObjectId,
    ref: 'Users'
  }],
  lastMessage: {
    type: Schema.Types.ObjectId,
    ref: 'Messages'
  },
  lastActivity: {
    type: Date,
    default: Date.now
  },
  createdBy: {
    type: Schema.Types.ObjectId,
    ref: 'Users',
    required: true
  }
}, {
  timestamps: true,
  toJSON: {
    transform: function(doc: any, ret: any) {
      ret.id = ret.id || ret._id.toString();
      delete ret._id;
      delete ret.__v;
      return ret;
    }
  }
});

type RoomSchemaType = InferSchemaType<typeof RoomSchema>;

interface IRoom extends RoomSchemaType, Document {}

RoomSchema.index({ participants: 1 });
RoomSchema.index({ type: 1 });
RoomSchema.index({ lastActivity: -1 });
RoomSchema.index({ createdBy: 1 });
RoomSchema.index({ 
  participants: 1, 
  type: 1 
});

RoomSchema.pre('save', function(next) {
  if (this.type === 'direct' && this.participants.length !== 2) {
    return next(new Error('Direct rooms must have exactly 2 participants'));
  }
  
  if (this.isNew && this.adminIds.length === 0) {
    this.adminIds = [this.createdBy];
  }
  
  next();
});

export default mongoose.model<IRoom>('Rooms', RoomSchema);