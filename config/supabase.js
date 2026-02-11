const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

// Validate environment variables
if (!process.env.SUPABASE_URL) {
    console.error('❌ Missing SUPABASE_URL in .env file');
    process.exit(1);
}

if (!process.env.SUPABASE_ANON_KEY) {
    console.error('❌ Missing SUPABASE_ANON_KEY in .env file');
    process.exit(1);
}

// Create Supabase client
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY
);

// Create admin client for admin operations
const supabaseAdmin = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_ANON_KEY
);

console.log('✅ Supabase client initialized');

module.exports = { supabase, supabaseAdmin };