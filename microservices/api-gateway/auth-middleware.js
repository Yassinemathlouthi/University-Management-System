// API Gateway - Authentication Middleware (JWT)
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'c079cd6499524041adbe4b62700c3fac818c4a027b271f45a1daad725592ee2defca71acc3a70a684a03981104c13aea63719bb972997282a7e85c4d2fc870de2fe7a9ee80a87a2a38a9a628a4060582f010c62a8c2f0177e6ff152eda3d66c14ea2e0b45c7c95684901970cf55d8792fcdc5ebb1f0396338f2896240fe0463787b79d4e33d89c2a15bc31d573e898c14bdc2451375e11fdeeb384f1e97e50f4ea15eddd4209346838adfb82e669cf14e121f2469d9ce272750e2d61af15f0409bbaa31465e1a353c49eef97d057500f5f19b0f28a716213ed7017193a09072060b5eb94016aeac8e108d52ac10838e56963160f2d3072af892d33394ab7e706';

function requireAuth(req, res, next) {
  try {
    let token = null;
    
    // Try to get token from Authorization header first
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7); // Remove 'Bearer ' prefix
    }
    
    // If no header token, check query parameter (for SSE connections)
    if (!token && req.query.token) {
      token = req.query.token;
    }
    
    if (!token) {
      console.log('[AUTH] No token provided');
      return res.status(401).json({ 
        error: 'Unauthorized', 
        message: 'No token provided' 
      });
    }
    
    // Log token info for debugging (first/last 10 chars only for security)
    console.log('[AUTH] Verifying token:', token.substring(0, 10) + '...' + token.substring(token.length - 10));

    // Verify token
    const decoded = jwt.verify(token, JWT_SECRET);
    
    console.log('[AUTH] Token verified successfully for user:', decoded.email);

    // Attach user info to request
    req.user = {
      userId: decoded.userId,
      email: decoded.email,
      roles: decoded.roles || []
    };

    // Continue to next middleware
    next();

  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      console.log('[AUTH] Token expired for request:', req.path);
      return res.status(401).json({ 
        error: 'TokenExpired', 
        message: 'Token expired - please login again' 
      });
    }
    
    if (error.name === 'JsonWebTokenError') {
      console.log('[AUTH] Invalid token:', error.message, 'for request:', req.path);
      return res.status(401).json({ 
        error: 'InvalidToken', 
        message: 'Invalid token - please login again' 
      });
    }

    console.error('[AUTH] Unexpected auth error:', error);
    return res.status(500).json({ 
      error: 'InternalError', 
      message: 'Authentication failed' 
    });
  }
}

// Optional: Check for specific roles
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !req.user.roles) {
      return res.status(401).json({ 
        error: 'Unauthorized', 
        message: 'Not authenticated' 
      });
    }

    const hasRole = allowedRoles.some(role => req.user.roles.includes(role));
    
    if (!hasRole) {
      return res.status(403).json({ 
        error: 'Forbidden', 
        message: 'Insufficient permissions' 
      });
    }

    next();
  };
}

module.exports = {
  requireAuth,
  requireRole
};
