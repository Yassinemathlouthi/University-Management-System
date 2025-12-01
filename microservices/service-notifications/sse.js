// Service Notifications - Server-Sent Events (SSE) Manager
const clients = new Map(); // Map<userId, Set<response>>

// Add client to SSE stream
function addClient(userId, res) {
  if (!clients.has(userId)) {
    clients.set(userId, new Set());
  }
  clients.get(userId).add(res);
  
  console.log(`✅ SSE client connected for user ${userId}. Total: ${clients.get(userId).size}`);
}

// Remove client from SSE stream
function removeClient(userId, res) {
  if (clients.has(userId)) {
    clients.get(userId).delete(res);
    if (clients.get(userId).size === 0) {
      clients.delete(userId);
    }
    console.log(`❌ SSE client disconnected for user ${userId}`);
  }
}

// Notify all clients for a specific user
function notifyClients(userId, notification) {
  if (clients.has(userId)) {
    const userClients = clients.get(userId);
    const data = JSON.stringify(notification);
    
    userClients.forEach(client => {
      try {
        client.write(`data: ${data}\n\n`);
      } catch (error) {
        console.error('Error sending SSE to client:', error);
        userClients.delete(client);
      }
    });
    
    console.log(`📨 Notification sent to ${userClients.size} client(s) for user ${userId}`);
  }
}

// SSE endpoint handler
function handleSSEConnection(req, res) {
  // Try to get userId from query token or header
  let userId = req.headers['x-user-id'];
  
  // If no header, try to decode token from query
  if (!userId && req.query.token) {
    try {
      const jwt = require('jsonwebtoken');
      const JWT_SECRET = process.env.JWT_SECRET || 'c079cd6499524041adbe4b62700c3fac818c4a027b271f45a1daad725592ee2defca71acc3a70a684a03981104c13aea63719bb972997282a7e85c4d2fc870de2fe7a9ee80a87a2a38a9a628a4060582f010c62a8c2f0177e6ff152eda3d66c14ea2e0b45c7c95684901970cf55d8792fcdc5ebb1f0396338f2896240fe0463787b79d4e33d89c2a15bc31d573e898c14bdc2451375e11fdeeb384f1e97e50f4ea15eddd4209346838adfb82e669cf14e121f2469d9ce272750e2d61af15f0409bbaa31465e1a353c49eef97d057500f5f19b0f28a716213ed7017193a09072060b5eb94016aeac8e108d52ac10838e56963160f2d3072af892d33394ab7e706';
      const decoded = jwt.verify(req.query.token, JWT_SECRET);
      userId = decoded.userId || decoded.id;
    } catch (error) {
      console.error('Invalid token for SSE:', error.message);
    }
  }
  
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized', message: 'User ID required' });
  }
  
  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering
  
  // Send initial connection message
  res.write(`data: ${JSON.stringify({ type: 'connected', message: 'SSE stream established' })}\n\n`);
  
  // Add client
  addClient(userId, res);
  
  // Send heartbeat every 30 seconds to keep connection alive
  const heartbeat = setInterval(() => {
    res.write(`: heartbeat\n\n`);
  }, 30000);
  
  // Handle client disconnect
  req.on('close', () => {
    clearInterval(heartbeat);
    removeClient(userId, res);
  });
}

module.exports = {
  handleSSEConnection,
  notifyClients,
  addClient,
  removeClient
};

