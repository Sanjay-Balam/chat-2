import { Elysia } from 'elysia';
import { JWTUtils } from '@/utils/jwt';
import { JWTPayload } from '@/types';

export const authMiddleware = new Elysia({ name: 'auth' })
  .derive({ as: 'scoped' }, async ({ headers }) => {
    try {
      const authHeader = headers.authorization;
      const token = JWTUtils.extractTokenFromHeader(authHeader);
      const decoded = JWTUtils.verifyToken(token);
      
      return {
        user: decoded,
        isAuthenticated: true
      };
    } catch (error) {
      return {
        user: null,
        isAuthenticated: false,
        authError: error instanceof Error ? error.message : 'Authentication failed'
      };
    }
  })
  .guard(
    {
      beforeHandle({ user, isAuthenticated, set }) {
        if (!isAuthenticated || !user) {
          set.status = 401;
          return {
            success: false,
            error: 'Unauthorized: Valid authentication required'
          };
        }
      }
    },
    (app) => app
  );

export const wsAuthMiddleware = {
  authenticate: (token: string): JWTPayload => {
    try {
      return JWTUtils.verifyToken(token);
    } catch (error) {
      throw new Error('WebSocket authentication failed: ' + (error instanceof Error ? error.message : 'Invalid token'));
    }
  }
};