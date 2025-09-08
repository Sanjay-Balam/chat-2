import { Elysia, t } from 'elysia';
import { authMiddleware } from '@/middleware/auth';
import { UserController } from '@/controllers/user-controller';
import { ApiResponse } from '@/types';

export const userRoutes = new Elysia({ prefix: '/users' })
  .use(authMiddleware)
  
  .get('/me', async ({ user }) => {
    try {
      const userData = await UserController.getUserById(user!.userId);
      
      if (!userData) {
        return {
          success: false,
          error: 'User not found'
        } as ApiResponse;
      }

      return {
        success: true,
        data: userData
      } as ApiResponse;
      
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch user data'
      } as ApiResponse;
    }
  })
  
  .get('/search', async ({ query, user, set }) => {
    try {
      if (!query.q || query.q.length < 2) {
        set.status = 400;
        return {
          success: false,
          error: 'Query must be at least 2 characters long'
        } as ApiResponse;
      }

      const users = await UserController.searchUsers(
        query.q,
        user!.userId,
        query.limit || 10
      );

      return {
        success: true,
        data: users
      } as ApiResponse;
      
    } catch (error) {
      set.status = 500;
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Search failed'
      } as ApiResponse;
    }
  }, {
    query: t.Object({
      q: t.String(),
      limit: t.Optional(t.Numeric())
    })
  })
  
  .put('/profile', async ({ body, user, set }) => {
    try {
      const success = await UserController.updateProfile(user!.userId, body);
      
      if (!success) {
        set.status = 400;
        return {
          success: false,
          error: 'Failed to update profile'
        } as ApiResponse;
      }

      return {
        success: true,
        message: 'Profile updated successfully'
      } as ApiResponse;
      
    } catch (error) {
      set.status = 400;
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Profile update failed'
      } as ApiResponse;
    }
  }, {
    body: t.Object({
      username: t.Optional(t.String({ minLength: 3, maxLength: 20 })),
      avatar: t.Optional(t.String())
    })
  })
  
  .get('/:userId', async ({ params, set }) => {
    try {
      const userData = await UserController.getUserById(params.userId);
      
      if (!userData) {
        set.status = 404;
        return {
          success: false,
          error: 'User not found'
        } as ApiResponse;
      }

      return {
        success: true,
        data: userData
      } as ApiResponse;
      
    } catch (error) {
      set.status = 500;
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch user'
      } as ApiResponse;
    }
  }, {
    params: t.Object({
      userId: t.String()
    })
  });