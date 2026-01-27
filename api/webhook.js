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
            subscription_id: session.subscription,
            subscription_status: 'active',
            access_token: accessToken,
            plan: session.metadata?.plan || 'annual',
            updated_at: new Date().toISOString(),
          }, { onConflict: 'email' });

        if (error) {
          console.error('Database error:', error);
          break;
        }

        await resend.emails.send({
          from: process.env.EMAIL_FROM || 'SalesMaster <noreply@yourdomain.com>',
          to: email,
          subject: 'Your SalesMaster Access',
          html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 500px; margin: 0 auto; padding: 40px 20px;">
              <h1 style="color: #0a0a0a; font-size: 24px;">Welcome to SalesMaster</h1>
              <p style="color: #333; line-height: 1.6;">Your AI sales coach is ready. Access it anytime with your personal link:</p>
              <a href="${process.env.BASE_URL}/chat?token=${accessToken}"
                 style="display: inline-block; background: #D4A853; color: #0a0a0a; padding: 14px 28px; text-decoration: none; font-weight: 600; border-radius: 4px; margin: 20px 0;">
                Open SalesMaster
              </a>
              <p style="color: #666; font-size: 14px;">Bookmark this link. It's your personal access key — don't share it.</p>
            </div>
          `,
        });

        break;
      }

      case 'customer.subscription.updated': {
        const sub = event.data.object;
        await supabase
          .from('users')
          .update({
            subscription_status: sub.status,
            updated_at: new Date().toISOString(),
          })
          .eq('subscription_id', sub.id);
        break;
      }

      case 'customer.subscription.deleted': {
        const sub = event.data.object;
        await supabase
          .from('users')
          .update({
            subscription_status: 'canceled',
            updated_at: new Date().toISOString(),
          })
          .eq('subscription_id', sub.id);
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
