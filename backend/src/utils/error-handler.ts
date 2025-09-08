import { Elysia } from 'elysia';

export interface AppError extends Error {
  statusCode?: number;
  isOperational?: boolean;
}

export class CustomError extends Error implements AppError {
  statusCode: number;
  isOperational: boolean;

  constructor(message: string, statusCode = 500, isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;

    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends CustomError {
  constructor(message: string) {
    super(message, 400);
  }
}

export class AuthenticationError extends CustomError {
  constructor(message: string = 'Authentication failed') {
    super(message, 401);
  }
}

export class AuthorizationError extends CustomError {
  constructor(message: string = 'Access denied') {
    super(message, 403);
  }
}

export class NotFoundError extends CustomError {
  constructor(message: string = 'Resource not found') {
    super(message, 404);
  }
}

export class ConflictError extends CustomError {
  constructor(message: string = 'Resource conflict') {
    super(message, 409);
  }
}

export const errorHandler = new Elysia({ name: 'error-handler' })
  .onError({ as: 'scoped' }, ({ code, error, set }) => {
    console.error('Error occurred:', error);

    switch (code) {
      case 'VALIDATION':
        set.status = 400;
        return {
          success: false,
          error: 'Validation failed',
          details: error.message
        };

      case 'NOT_FOUND':
        set.status = 404;
        return {
          success: false,
          error: 'Resource not found'
        };

      case 'PARSE':
        set.status = 400;
        return {
          success: false,
          error: 'Invalid request format'
        };

      case 'INTERNAL_SERVER_ERROR':
        set.status = 500;
        return {
          success: false,
          error: 'Internal server error'
        };

      default:
        if (error instanceof CustomError) {
          set.status = error.statusCode;
          return {
            success: false,
            error: error.message
          };
        }

        set.status = 500;
        return {
          success: false,
          error: process.env.NODE_ENV === 'production' 
            ? 'Something went wrong' 
            : error.message
        };
    }
  });

export const handleAsyncErrors = (fn: Function) => {
  return async (...args: any[]) => {
    try {
      return await fn(...args);
    } catch (error) {
      console.error('Async error:', error);
      throw error;
    }
  };
};

export const logError = (error: Error, context?: string) => {
  const timestamp = new Date().toISOString();
  const contextStr = context ? `[${context}] ` : '';
  
  console.error(`${timestamp} ${contextStr}ERROR:`, {
    message: error.message,
    stack: error.stack,
    ...(error instanceof CustomError && {
      statusCode: error.statusCode,
      isOperational: error.isOperational
    })
  });
};