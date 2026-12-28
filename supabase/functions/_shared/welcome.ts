import { brand } from './email-brand.ts';

export function welcome(name: string, email: string, url: string, setup?: string) {
  const first = name.trim().split(/\s+/)[0];
  const pass = setup ? 'Set Your Password: ' + setup : 'Use your existing sign-in method.';
  const lines = [
    'Hey ' + first + ',',
    'Thank you for enrolling in 3D Printing Millionaire!',
    "Your payment was successful, and you're officially part of the program. Welcome aboard!",
    'Here are your course login details:',
    'Course URL: ' + url,
    'Username: ' + email,
    'Password: ' + pass,
    'Click the link above, log in and start your learning journey!',
    "We're excited to help you take your first step towards building your own 3D printing business.",
    'See you inside!',
    'Best,\nTeam ' + brand,
  ];
  const esc = (v: string) =>
    v
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  const html =
    '<table role="presentation" width="100%" bgcolor="#f6f6f6"><tr><td align="center"><table role="presentation" width="100%" style="table-layout:fixed;max-width:580px;background:white;font:16px/1.55 Arial;color:#171717"><tr><td style="padding:24px;background:#141210;color:white;font-size:17px"><img src="' +
    esc(new URL('/3dpm-dark.png', url).href) +
    '" alt="' +
    brand +
    '" width="136" height="30" style="display:block;border:0"></td></tr><tr><td style="padding:24px;overflow-wrap:anywhere">' +
    lines
      .map((l, i) => {
        if (i === 4) {
          return (
            '<p>Course URL: <a style="word-break:break-all" href="' +
            esc(url) +
            '">' +
            esc(url) +
            '</a></p>'
          );
        }
        if (i === 6) {
          return (
            '<p>Password: ' +
            (setup ? 'Set your password using this single-use link.' : pass) +
            '</p><table role="presentation"><tr><td bgcolor="#171717" style="padding:14px 20px"><a style="color:#ffda37;font-weight:bold" href="' +
            esc(setup || url) +
            '">' +
            (setup ? 'SET YOUR PASSWORD' : 'ACCESS MY COURSE') +
            '</a></td></tr></table>'
          );
        }
        return '<p>' + esc(l).replace('\n', '<br>') + '</p>';
      })
      .join('') +
    '</td></tr></table></td></tr></table>';
  return {
    html,
    text: lines.join('\n\n'),
    subject: 'Welcome to ' + brand + ' | Your course access',
  };
}
