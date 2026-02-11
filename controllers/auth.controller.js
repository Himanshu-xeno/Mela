const bcrypt = require('bcryptjs');
const { supabase } = require('../config/supabase');
const { generateToken } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');

// Register new user
const register = asyncHandler(async (req, res) => {
    const { name, phone, password, role = 'pilgrim' } = req.body;

    // Validation
    if (!name || !phone || !password) {
        return res.status(400).json({
            success: false,
            error: { message: 'Name, phone and password are required' }
        });
    }

    // Check if user exists
    const { data: existingUser } = await supabase
        .from('users')
        .select('id')
        .eq('phone', phone)
        .single();

    if (existingUser) {
        return res.status(409).json({
            success: false,
            error: { message: 'Phone number already registered' }
        });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const password_hash = await bcrypt.hash(password, salt);

    // Create user
    const { data: user, error } = await supabase
        .from('users')
        .insert([{
            name,
            phone,
            password_hash,
            role
        }])
        .select('id, name, phone, role')
        .single();

    if (error) {
        return res.status(400).json({
            success: false,
            error: { message: 'Registration failed' }
        });
    }

    // Generate token
    const token = generateToken(user.id, user.role);

    res.status(201).json({
        success: true,
        message: 'Registration successful!',
        data: { user, token }
    });
});

// Login user
const login = asyncHandler(async (req, res) => {
    const { phone, password } = req.body;

    if (!phone || !password) {
        return res.status(400).json({
            success: false,
            error: { message: 'Phone and password are required' }
        });
    }

    // Find user
    const { data: user, error } = await supabase
        .from('users')
        .select('*')
        .eq('phone', phone)
        .single();

    if (error || !user) {
        return res.status(401).json({
            success: false,
            error: { message: 'Invalid credentials' }
        });
    }

    // Verify password
    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) {
        return res.status(401).json({
            success: false,
            error: { message: 'Invalid credentials' }
        });
    }

    // Generate token
    const token = generateToken(user.id, user.role);

    // Remove password from response
    delete user.password_hash;

    res.json({
        success: true,
        message: 'Login successful!',
        data: { user, token }
    });
});

module.exports = { register, login };