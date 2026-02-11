// =====================================================
// 🕉️ SANGAM SURAKSHA - ROLE MIDDLEWARE
// =====================================================

const { errorResponse } = require('../utils/response');

const roleMiddleware = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return errorResponse(res, 'Authentication required', null, 401);
    }
    
    if (!allowedRoles.includes(req.user.role)) {
      return errorResponse(
        res, 
        `Access denied. Required roles: ${allowedRoles.join(', ')}`, 
        null, 
        403
      );
    }
    
    next();
  };
};

// Specific role checks
const isAdmin = roleMiddleware('admin');
const isPolice = roleMiddleware('admin', 'police');
const isMedical = roleMiddleware('admin', 'medical');
const isVolunteer = roleMiddleware('admin', 'volunteer');
const isStaff = roleMiddleware('admin', 'police', 'medical', 'volunteer');

module.exports = {
  roleMiddleware,
  isAdmin,
  isPolice,
  isMedical,
  isVolunteer,
  isStaff
};