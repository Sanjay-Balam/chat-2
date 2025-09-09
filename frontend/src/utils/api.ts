interface ApiResponse<T = any> {
  status: 'success' | 'error';
  data?: T;
  message?: string;
  pagination?: any;
}

interface FetchError {
  message: string;
  status?: number;
}

export const chatApiRequest = async (
  endpoint: string,
  method: string = 'GET',
  data?: any,
  isSignedRequest: boolean = true,
  isAuditLog: boolean = false
): Promise<ApiResponse> => {
  try {
    const headers: any = {
      "Content-Type": "application/json",
    };

    // Check for auth token if signed request
    if (!localStorage?.getItem("authToken") && isSignedRequest) {
      throw new Error("Unauthorized - No auth token found");
    }

    if (isSignedRequest) {
      headers["Authorization"] = `Bearer ${localStorage?.getItem("authToken")}`;
    }

    if (!process.env.NEXT_PUBLIC_API_BASE_URL) {
      throw new Error("NEXT_PUBLIC_API_BASE_URL is not set");
    }

    // Extract table/resource name from endpoint for audit logs
    const endpointParts = endpoint.split('/').filter(part => part);
    const resource = endpointParts[0] || 'unknown';

    console.log("API Request:", {
      endpoint,
      method,
      resource,
      hasAuth: !!headers["Authorization"]
    });

    // Add audit logs to the data if needed
    const requestData = isAuditLog ? {
      ...data,
      auditLog: getAuditData(resource)
    } : data;

    console.log("Request data:", requestData);

    // Make the API call
    const response = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/${endpoint}`, {
      method,
      headers: headers,
      body: method !== "GET" && requestData ? JSON.stringify(requestData) : undefined,
    });

    const result = await response?.json();

    if (response.ok) {
      // Handle different success response formats
      if (result.success === true) {
        return { 
          status: "success", 
          data: result.data, 
          pagination: result?.pagination || null 
        };
      }
      
      // Handle backend responses with direct data
      if (result.data) {
        return { 
          status: "success", 
          data: result.data, 
          message: result.message 
        };
      }
      
      // Handle responses with items array
      if (result.items) {
        return { 
          status: "success", 
          data: result.items 
        };
      }
      
      // Fallback for successful responses
      return { 
        status: "success", 
        data: result 
      };
      
    } else {
      const errorData: FetchError = result;
      return {
        status: "error",
        message: errorData.message || `HTTP ${response.status}: ${response.statusText}`,
      };
    }
  } catch (error: any) {
    console.error("API Request Error:", error);
    
    // Handle JSON parsing errors
    if (error instanceof SyntaxError) {
      return { status: "error", message: "Invalid JSON response from server" };
    }

    // Handle network errors
    if (error instanceof TypeError) {
      return { status: "error", message: "Network error - check your connection" };
    }

    return { 
      status: "error", 
      message: error.message || "Unexpected error occurred" 
    };
  }
};

// Helper function for audit data (simplified version)
const getAuditData = (resource: string) => {
  const user = localStorage?.getItem("authUser");
  const userData = user ? JSON.parse(user) : null;
  
  return {
    timestamp: new Date().toISOString(),
    userId: userData?.userId || 'unknown',
    username: userData?.username || 'unknown',
    action: resource,
    userAgent: navigator.userAgent,
    ip: 'client-side' // Would need server-side to get real IP
  };
};

// Convenience methods for common HTTP operations
export const apiGet = (endpoint: string, isSignedRequest: boolean = true) => 
  chatApiRequest(endpoint, 'GET', undefined, isSignedRequest);

export const apiPost = (endpoint: string, data: any, isSignedRequest: boolean = true, isAuditLog: boolean = false) => 
  chatApiRequest(endpoint, 'POST', data, isSignedRequest, isAuditLog);

export const apiPut = (endpoint: string, data: any, isSignedRequest: boolean = true, isAuditLog: boolean = false) => 
  chatApiRequest(endpoint, 'PUT', data, isSignedRequest, isAuditLog);

export const apiDelete = (endpoint: string, isSignedRequest: boolean = true, isAuditLog: boolean = false) => 
  chatApiRequest(endpoint, 'DELETE', undefined, isSignedRequest, isAuditLog);

export const apiPatch = (endpoint: string, data: any, isSignedRequest: boolean = true, isAuditLog: boolean = false) => 
  chatApiRequest(endpoint, 'PATCH', data, isSignedRequest, isAuditLog);

// Chat-specific API methods
export const chatApi = {
  // Authentication
  login: (credentials: { email: string; password: string }) => 
    apiPost('auth/login', credentials, false),
  
  register: (userData: { username: string; email: string; password: string }) => 
    apiPost('auth/register', userData, false),

  // User operations
  getCurrentUser: () => apiGet('users/me'),
  searchUsers: (query: string) => apiGet(`users/search?q=${encodeURIComponent(query)}`),
  updateProfile: (data: any) => apiPut('users/me', data, true, true),

  // Room/Chat operations
  getRooms: () => apiGet('rooms'),
  createRoom: (participants: string[]) => apiPost('rooms', { participants }, true, true),
  getRoomMessages: (roomId: string) => apiGet(`rooms/${roomId}/messages`),
  sendMessage: (roomId: string, content: string) => apiPost(`rooms/${roomId}/messages`, { content }, true, true),
  markMessagesAsRead: (roomId: string, messageIds: string[]) => apiPatch(`rooms/${roomId}/messages/read`, { messageIds }, true, true),

  // Room management
  addParticipant: (roomId: string, userId: string) => apiPost(`rooms/${roomId}/participants`, { userId }, true, true),
  removeParticipant: (roomId: string, userId: string) => apiDelete(`rooms/${roomId}/participants/${userId}`, true, true),
  updateRoom: (roomId: string, data: any) => apiPut(`rooms/${roomId}`, data, true, true),
  deleteRoom: (roomId: string) => apiDelete(`rooms/${roomId}`, true, true),

  // Search and discovery
  search: (query: string, type: 'users' | 'rooms' = 'users') => 
    apiGet(`search?q=${encodeURIComponent(query)}&type=${type}`),
};

export default chatApi;