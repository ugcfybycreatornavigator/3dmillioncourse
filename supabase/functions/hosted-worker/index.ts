import nodemailer from 'npm:nodemailer@7';
import { reply, same, service } from '../_shared/common.ts';
import { read } from '../_shared/hosted.ts';
import { welcome } from '../_shared/welcome.ts';
import { sender } from '../_shared/email-brand.ts';
const env = (k: string) => Deno.env.get(k) || '';
Deno.serve(async (req) => {
  const secret = env('AUTOMATION_WORKER_SECRET');
  if (!secret || !same(req.headers.get('x-worker-secret') || '', secret)) {
    return reply({}, 403);
  }
  const host = env('SMTP_HOST'),
    user = env('SMTP_USER') || env('SMTP_FROM_EMAIL'),
    pass = env('SMTP_PASS') || env('SMTP_PASSWORD'),
    from = env('SMTP_FROM_EMAIL'),
    app = env('APP_URL') || env('APP_ORIGIN');
  if (
    !host ||
    !user ||
    !pass ||
    !from ||
    env('SMTP_PORT') !== '465' ||
    env('SMTP_SECURE') === 'false' ||
    !/^https:\/\/[^/]+\/?$/.test(app)
  )
    return reply({ error: 'Check SMTP and HTTPS app origin' }, 503);
  const db = service();
  try {
    const j = await read(db.rpc('hosted_take').maybeSingle());
    if (!j) return reply({ idle: true });
    let sending = false;
    const finish = (mail: string, extra = {}) =>
      read(
        db
          .from('hosted_sales')
          .update({ mail, ...extra })
          .eq('payment_id', j.payment_id)
          .eq('lease', j.lease)
          .eq('mail', 'processing'),
      );
    try {
      const u = await read(db.rpc('hosted_user', { address: j.email }).maybeSingle());
      const enrollment = await read(
        db
          .from('enrollments')
          .select('user_id')
          .eq('user_id', j.student)
          .eq('course_id', j.course_id)
          .maybeSingle(),
      );
      if (!enrollment || u?.uid !== j.student || (!u.confirmed && !u.managed)) {
        return (await finish('review', { mail_error: 'Account changed' }), reply({}));
      }
      const url = new URL('/app/learn/' + j.course_id, app).href;
      const transport = nodemailer.createTransport({
        host,
        port: 465,
        secure: true,
        auth: { user, pass },
        connectionTimeout: 10000,
        socketTimeout: 20000,
        logger: false,
      });
      let setup;
      if (!u.confirmed) {
        const link = await db.auth.admin.generateLink({
          type: 'recovery',
          email: j.email,
          options: { redirectTo: new URL('/reset', app).href },
        });
        if (link.error || link.data.user.id !== j.student || !link.data.properties.action_link)
          throw Error();
        setup = link.data.properties.action_link;
      }
      sending = true;
      const info = await transport.sendMail({
        from: sender(from),
        replyTo: env('SMTP_REPLY_TO') || undefined,
        to: [{ address: j.email, name: '' }],
        ...welcome(j.name, j.email, url, setup),
      });
      await finish('accepted', {
        message_id: info.messageId,
        mail_error: null,
      });
    } catch (err) {
      const e = err as any;
      const uncertain =
        sending && !e.responseCode && !['CONN', 'AUTH', 'MAIL FROM', 'RCPT TO'].includes(e.command);
      const state = uncertain
        ? 'review'
        : j.tries >= 5 || e.responseCode >= 500
          ? 'failed'
          : 'retrying';
      await finish(state, {
        mail_error: uncertain
          ? 'Check SMTP acceptance'
          : e.code === 'EAUTH'
            ? 'Authentication failed'
            : 'Delivery failed',
        next_try: new Date(Date.now() + 60000 * 3 ** j.tries).toISOString(),
      });
    }
    return reply({ processed: true });
  } catch {
    return reply({}, 500);
  }
});
