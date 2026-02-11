// auth.js
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseKey = process.env.SUPABASE_ANON_KEY || 'placeholder-key';
const supabase = createClient(supabaseUrl, supabaseKey);

/**
 * Middleware: Verify JWT token
 * Automatically attaches req.user
 */
const verifyToken = async (req, res, next) => {
    try {
        // Dev mode: skip auth and use a test user
        if (process.env.NODE_ENV === 'development' || process.env.SKIP_AUTH === 'true') {
            req.user = {
                id: 'test-user-id',        // UUID string
                name: 'Test User',
                phone: '9999988888',
                role: 'admin'
            };
            return next();
        }

        const authHeader = req.headers['authorization'];
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({
                success: false,
                error: { message: 'Access denied. No token provided or invalid format.' }
            });
        }

        const token = authHeader.split(' ')[1];

        // Verify JWT token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Attach user info from token
        req.user = {
            id: decoded.userId,
            role: decoded.role
        };

        // Optional: verify against Supabase users table
        // const { data: user, error } = await supabase
        //     .from('users')
        //     .select('id, name, phone, role')
        //     .eq('id', decoded.userId)
        //     .single();
        // if (error || !user) {
        //     return res.status(401).json({ success: false, error: { message: 'Invalid token.' } });
        // }
        // req.user = user;

        next();
    } catch (error) {
        console.error('Auth error:', error.message);
        return res.status(401).json({
            success: false,
            error: { message: 'Invalid or expired token' }
        });
    }
};

/**
 * Generate JWT token
 * @param {string} userId - UUID or unique ID of user
 * @param {string} role - User role (pilgrim/admin/staff)
 * @returns JWT token string
 */
const generateToken = (userId, role) => {
    return jwt.sign(
        { userId, role },
        process.env.JWT_SECRET || 'default_secret_key',
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );
};

module.exports = { verifyToken, generateToken };
