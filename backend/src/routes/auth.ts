import { Elysia, t } from 'elysia';
import { UserController } from '@/controllers/user-controller';
import { ApiResponse } from '@/types';

export const authRoutes = new Elysia({ prefix: '/auth' })
  .post('/register', async ({ body, set }) => {
    try {
      const result = await UserController.register(body);
      
      return {
        success: true,
        data: result,
        message: 'User registered successfully'
      } as ApiResponse;
      
    } catch (error) {
      set.status = 400;
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Registration failed'
      } as ApiResponse;
    }
  }, {
    body: t.Object({
      username: t.String({ minLength: 3, maxLength: 20 }),
      email: t.String({ format: 'email' }),
      password: t.String({ minLength: 6 })
    })
  })
  
  .post('/login', async ({ body, set }) => {
    try {
      const result = await UserController.login(body);
      
      return {
        success: true,
        data: result,
        message: 'Login successful'
      } as ApiResponse;
      
    } catch (error) {
      set.status = 401;
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Login failed'
      } as ApiResponse;
    }
  }, {
    body: t.Object({
      email: t.String({ format: 'email' }),
      password: t.String()
    })
  });