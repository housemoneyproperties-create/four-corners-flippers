const { createClient } = require('@supabase/supabase-js');
const { validateToken } = require('../lib/auth');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const token = req.headers.authorization?.replace('Bearer ', '');
  const user = await validateToken(token);

  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

  const { search, limit = 50, offset = 0 } = req.query;

  let query = supabase
    .from('users')
    .select('id, display_name, bio, location, avatar_url, deals_closed, created_at')
    .eq('subscription_status', 'active')
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (search) {
    query = query.or(`display_name.ilike.%${search}%,location.ilike.%${search}%`);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Members fetch error:', error);
    return res.status(500).json({ error: 'Failed to fetch members' });
  }

  return res.status(200).json({ members: data });
};
