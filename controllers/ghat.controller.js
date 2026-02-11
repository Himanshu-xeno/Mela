const { supabase } = require('../config/supabase');
const { asyncHandler } = require('../middleware/errorHandler');

// Get all ghats
const getAllGhats = asyncHandler(async (req, res) => {
    const { data, error } = await supabase
        .from('ghats')
        .select('*')
        .order('name');

    if (error) {
        return res.status(400).json({
            success: false,
            error: { message: error.message }
        });
    }

    res.json({
        success: true,
        count: data.length,
        data
    });
});

// Get ghat by ID
const getGhatById = asyncHandler(async (req, res) => {
    const { id } = req.params;

    const { data, error } = await supabase
        .from('ghats')
        .select('*')
        .eq('id', id)
        .single();

    if (error) {
        return res.status(404).json({
            success: false,
            error: { message: 'Ghat not found' }
        });
    }

    res.json({
        success: true,
        data
    });
});

module.exports = { getAllGhats, getGhatById };