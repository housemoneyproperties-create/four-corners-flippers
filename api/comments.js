const { createClient } = require('@supabase/supabase-js');
const { validateToken } = require('../lib/auth');

module.exports = async function handler(req, res) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  const user = await validateToken(token);

  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

  // GET - List comments for a post
  if (req.method === 'GET') {
    const { post_id } = req.query;

    if (!post_id) {
      return res.status(400).json({ error: 'post_id required' });
    }

    const { data, error } = await supabase
      .from('comments')
      .select(`
        id,
        content,
        created_at,
        user_id,
        users (
          id,
          display_name,
          avatar_url
        )
      `)
      .eq('post_id', post_id)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Comments fetch error:', error);
      return res.status(500).json({ error: 'Failed to fetch comments' });
    }

    return res.status(200).json({ comments: data });
  }

  // POST - Create a comment
  if (req.method === 'POST') {
    const { post_id, content } = req.body;

    if (!post_id || !content) {
      return res.status(400).json({ error: 'post_id and content required' });
    }

    const { data, error } = await supabase
      .from('comments')
      .insert({
        post_id,
        user_id: user.id,
        content: content.trim(),
      })
      .select(`
        id,
        content,
        created_at,
        user_id,
        users (
          id,
          display_name,
          avatar_url
        )
      `)
      .single();

    if (error) {
      console.error('Comment creation error:', error);
      return res.status(500).json({ error: 'Failed to create comment' });
    }

    return res.status(201).json({ comment: data });
  }

  return res.status(405).json({ error: 'Method not allowed' });
};
