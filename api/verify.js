const Stripe = require('stripe');
const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { session_id } = req.query;
  if (!session_id) {
    return res.status(400).json({ error: 'Missing session_id' });
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

  try {
    const session = await stripe.checkout.sessions.retrieve(session_id);
    const email = session.customer_details.email;

    // Check if webhook already created the user
    let user = null;
    for (let i = 0; i < 5; i++) {
      const { data } = await supabase
        .from('users')
        .select('access_token')
        .eq('email', email)
        .single();

      if (data) {
        user = data;
        break;
      }
      await new Promise(r => setTimeout(r, 1000));
    }

    // Webhook hasn't fired yet — create user directly
    if (!user) {
      const accessToken = crypto.randomUUID();
      const { data } = await supabase
        .from('users')
        .upsert({
          email,
          stripe_customer_id: session.customer,
          subscription_id: session.subscription,
          subscription_status: 'active',
          access_token: accessToken,
          plan: session.metadata?.plan || 'annual',
          updated_at: new Date().toISOString(),
        }, { onConflict: 'email' })
        .select('access_token')
        .single();

      user = data;
    }

    res.writeHead(302, { Location: `/chat?token=${user.access_token}` });
    res.end();
  } catch (err) {
    console.error('Verify error:', err);
    res.status(500).json({ error: 'Verification failed' });
  }
};
