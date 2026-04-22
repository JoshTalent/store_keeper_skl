// controllers/auth.controller.js
const authService = require('../services/auth.service');
const auditService = require('../services/audit.service');

const login = async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const result = await authService.login(username, password);
    
    // Audit logging for user login
    if (result.user) {
      await auditService.logUserLogin(result.user, req);
    }
    
    res.json(result);
  } catch (error) {
    res.status(401).json({ error: error.message });
  }
};

const logout = async (req, res) => {
  try {
    // Audit logging for user logout
    if (req.user) {
      await auditService.logAction(
        req.user,
        auditService.ACTIONS.USER.LOGOUT,
        'users',
        req.user.id,
        req.user.username,
        null,
        { logout_time: new Date().toISOString() },
        req
      );
    }
    
    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};