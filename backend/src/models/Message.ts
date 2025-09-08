import mongoose, { Schema, Document, type InferSchemaType } from 'mongoose';

const ReadReceiptSchema = new Schema({
  userId: {
    type: Schema.Types.ObjectId,
    ref: 'Users',
    required: true
  },
  readAt: {
    type: Date,
    default: Date.now
  }
}, { _id: false });

const MessageSchema = new Schema({
  roomId: {
    type: Schema.Types.ObjectId,
    ref: 'Rooms',
    required: true
  },
  senderId: {
    type: Schema.Types.ObjectId,
    ref: 'Users',
    required: true
  },
  content: {
    type: String,
    required: true,
    maxlength: 5000
  },
  messageType: {
    type: String,
    required: true,
    enum: ['text', 'image', 'file', 'voice'],
    default: 'text'
  },
  replyTo: {
    type: Schema.Types.ObjectId,
    ref: 'Messages'
  },
  isEdited: {
    type: Boolean,
    default: false
  },
  editedAt: {
    type: Date
  },
  deliveredTo: [{
    type: Schema.Types.ObjectId,
    ref: 'Users'
  }],
  readBy: [ReadReceiptSchema]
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

type MessageSchemaType = InferSchemaType<typeof MessageSchema>;

interface IMessage extends MessageSchemaType, Document {}

MessageSchema.index({ roomId: 1, createdAt: -1 });
MessageSchema.index({ senderId: 1 });
MessageSchema.index({ createdAt: -1 });
MessageSchema.index({ 
  roomId: 1, 
  'readBy.userId': 1 
});
MessageSchema.index({ 
  roomId: 1, 
  senderId: 1, 
  'readBy.userId': 1 
});

MessageSchema.pre('save', function(next) {
  if (this.isEdited && !this.editedAt) {
    this.editedAt = new Date();
  }
  next();
});

export default mongoose.model<IMessage>('Messages', MessageSchema);