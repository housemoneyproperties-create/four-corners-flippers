const Stripe = require('stripe');
const { buffer } = require('micro');
const { createClient } = require('@supabase/supabase-js');
const { Resend } = require('resend');
const crypto = require('crypto');

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const resend = new Resend(process.env.RESEND_API_KEY);

async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).end();
  }

  let event;
  try {
    const buf = await buffer(req);
    const sig = req.headers['stripe-signature'];
    event = stripe.webhooks.constructEvent(buf, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).json({ error: 'Invalid signature' });
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        const email = session.customer_details.email;
        const accessToken = crypto.randomUUID();

        const { error } = await supabase
          .from('users')
          .upsert({
            email,
            stripe_customer_id: session.customer,
            subscription_status: 'active',
            access_token: accessToken,
            plan: 'lifetime',
            updated_at: new Date().toISOString(),
          }, { onConflict: 'email' });

        if (error) {
          console.error('Database error:', error);
          break;
        }

        await resend.emails.send({
          from: process.env.EMAIL_FROM || 'Four Corners Flippers <noreply@yourdomain.com>',
          to: email,
          subject: 'Welcome to Four Corners Flippers',
          html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 500px; margin: 0 auto; padding: 40px 20px;">
              <h1 style="color: #0a0a0a; font-size: 24px;">Welcome to Four Corners Flippers!</h1>
              <p style="color: #333; line-height: 1.6;">You're in. Your AI mentor is ready to help you build wealth through real estate in the Four Corners.</p>
              <p style="color: #333; line-height: 1.6;">Access your membership anytime with your personal link:</p>
              <a href="${process.env.BASE_URL}/chat?token=${accessToken}"
                 style="display: inline-block; background: #D4A853; color: #0a0a0a; padding: 14px 28px; text-decoration: none; font-weight: 600; border-radius: 4px; margin: 20px 0;">
                Access Your Membership
              </a>
              <p style="color: #666; font-size: 14px;">Bookmark this link — it's your personal access key.</p>
              <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
              <p style="color: #333; line-height: 1.6;"><strong>What's next?</strong></p>
              <ul style="color: #333; line-height: 1.8;">
                <li>Ask your AI mentor anything about real estate investing</li>
                <li>Join the community and introduce yourself</li>
                <li>Check the calendar for upcoming live calls</li>
              </ul>
              <p style="color: #666; font-size: 14px; margin-top: 30px;">Questions? Just reply to this email.</p>
            </div>
          `,
        });

        break;
      }
    }
  } catch (err) {
    console.error('Webhook handler error:', err);
  }

  res.status(200).json({ received: true });
}

module.exports = handler;
module.exports.config = {
  api: { bodyParser: false },
};
