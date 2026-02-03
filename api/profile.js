const { createClient } = require('@supabase/supabase-js');
const { validateToken } = require('../lib/auth');

module.exports = async function handler(req, res) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  const user = await validateToken(token);

  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

  // GET - Get own profile
  if (req.method === 'GET') {
    const { data, error } = await supabase
      .from('users')
      .select('id, email, display_name, bio, location, avatar_url, deals_closed, created_at')
      .eq('id', user.id)
      .single();

    if (error) {
      console.error('Profile fetch error:', error);
      return res.status(500).json({ error: 'Failed to fetch profile' });
    }

    return res.status(200).json({ profile: data });
  }

  // PUT - Update own profile
  if (req.method === 'PUT') {
    const { display_name, bio, location, deals_closed } = req.body;

    const updates = {
      updated_at: new Date().toISOString(),
    };

    if (display_name !== undefined) updates.display_name = display_name?.trim() || null;
    if (bio !== undefined) updates.bio = bio?.trim() || null;
    if (location !== undefined) updates.location = location?.trim() || null;
    if (deals_closed !== undefined && typeof deals_closed === 'number') {
      updates.deals_closed = Math.max(0, Math.floor(deals_closed));
    }

    const { data, error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', user.id)
      .select('id, email, display_name, bio, location, avatar_url, deals_closed, created_at')
      .single();

    if (error) {
      console.error('Profile update error:', error);
      return res.status(500).json({ error: 'Failed to update profile' });
    }

    return res.status(200).json({ profile: data });
  }

  return res.status(405).json({ error: 'Method not allowed' });
};
