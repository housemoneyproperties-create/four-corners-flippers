const { createClient } = require('@supabase/supabase-js');
const { validateToken } = require('../lib/auth');

module.exports = async function handler(req, res) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  const user = await validateToken(token);

  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

  // GET - List posts
  if (req.method === 'GET') {
    const { category, limit = 50, offset = 0 } = req.query;

    let query = supabase
      .from('posts')
      .select(`
        id,
        title,
        content,
        category,
        created_at,
        user_id,
        users (
          id,
          display_name,
          avatar_url
        )
      `)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (category && category !== 'all') {
      query = query.eq('category', category);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Posts fetch error:', error);
      return res.status(500).json({ error: 'Failed to fetch posts' });
    }

    return res.status(200).json({ posts: data });
  }

  // POST - Create a post
  if (req.method === 'POST') {
    const { title, content, category = 'general' } = req.body;

    if (!title || !content) {
      return res.status(400).json({ error: 'Title and content required' });
    }

    const validCategories = ['general', 'wins', 'questions', 'deals', 'resources'];
    if (!validCategories.includes(category)) {
      return res.status(400).json({ error: 'Invalid category' });
    }

    const { data, error } = await supabase
      .from('posts')
      .insert({
        user_id: user.id,
        title: title.trim(),
        content: content.trim(),
        category,
      })
      .select()
      .single();

    if (error) {
      console.error('Post creation error:', error);
      return res.status(500).json({ error: 'Failed to create post' });
    }

    return res.status(201).json({ post: data });
  }

  return res.status(405).json({ error: 'Method not allowed' });
};
