const { createClient } = require('@supabase/supabase-js');
const { Resend } = require('resend');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ error: 'Email required' });
  }

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
  const resend = new Resend(process.env.RESEND_API_KEY);

  const { data: user } = await supabase
    .from('users')
    .select('access_token, subscription_status')
    .eq('email', email.toLowerCase().trim())
    .single();

  // Always return success to prevent email enumeration
  if (!user || user.subscription_status !== 'active') {
    return res.status(200).json({ sent: true });
  }

  await resend.emails.send({
    from: process.env.EMAIL_FROM || 'Four Corners Flippers <noreply@yourdomain.com>',
    to: email,
    subject: 'Your Four Corners Flippers Access Link',
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 500px; margin: 0 auto; padding: 40px 20px;">
        <h1 style="color: #0a0a0a; font-size: 24px;">Your Access Link</h1>
        <p style="color: #333; line-height: 1.6;">Here's your personal Four Corners Flippers access link:</p>
        <a href="${process.env.BASE_URL}/chat?token=${user.access_token}"
           style="display: inline-block; background: #D4A853; color: #0a0a0a; padding: 14px 28px; text-decoration: none; font-weight: 600; border-radius: 4px; margin: 20px 0;">
          Access Your Membership
        </a>
        <p style="color: #666; font-size: 14px;">Bookmark this link — it's your personal access key.</p>
      </div>
    `,
  });

  res.status(200).json({ sent: true });
};
