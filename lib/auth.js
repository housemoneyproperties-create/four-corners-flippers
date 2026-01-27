const { supabase } = require('./supabase');

async function validateToken(token) {
  if (!token) return null;

  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('access_token', token)
    .eq('subscription_status', 'active')
    .single();

  if (error || !data) return null;
  return data;
}

module.exports = { validateToken };
