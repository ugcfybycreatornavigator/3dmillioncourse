export interface EmailTemplateSeed {
  slug: string;
  name: string;
  category: string;
  subject: string;
  html_body: string;
}

function wrapEmailHtml(
  eyebrow: string,
  heading: string,
  bodyParagraphs: string[],
  ctaLabel: string,
  ctaUrl: string,
): string {
  const paragraphsHtml = bodyParagraphs
    .map(
      p =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#3d352a;">${p}</p>`,
    )
    .join('\n              ');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${heading}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8f6f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1a1714;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8f6f0;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e6dfd1;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background-color:#1a1714;padding:22px 28px;border-bottom:3px solid #d9a841;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size:18px;font-weight:800;letter-spacing:-0.03em;color:#ffffff;">
                    <span style="color:#f2cf74;">3DPM</span> &middot; 3D Printing Millionaire
                  </td>
                  <td align="right" style="font-size:11px;font-weight:700;letter-spacing:0.08em;color:#d9a841;text-transform:uppercase;">
                    ${eyebrow}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:30px 28px 24px;">
              <h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;letter-spacing:-0.02em;color:#1a1714;">
                ${heading}
              </h1>
              ${paragraphsHtml}
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0 8px;">
                <tr>
                  <td style="border-radius:10px;background-color:#d9a841;">
                    <a href="${ctaUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 24px;font-size:15px;font-weight:700;color:#1a1714;text-decoration:none;border-radius:10px;">
                      ${ctaLabel} &rarr;
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background-color:#fcfaf5;border-top:1px solid #ece5d8;font-size:12px;line-height:1.6;color:#6e6558;">
              <p style="margin:0 0 6px;">
                You are receiving this email from <strong>3D Printing Millionaire (3dmillionaire)</strong> because you subscribed or registered for updates.
              </p>
              <p style="margin:0;">
                Prefer fewer emails? <a href="{{UNSUBSCRIBE_LINK}}" style="color:#805611;text-decoration:underline;">Unsubscribe from marketing emails</a>.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export const SYSTEM_EMAIL_TEMPLATES: EmailTemplateSeed[] = [
  {
    slug: 'workshop-announcement',
    name: 'Workshop Announcement',
    category: 'Workshop Marketing',
    subject: 'Live Workshop: Start Your Own 3D Printing Business From Home',
    html_body: wrapEmailHtml(
      'LIVE WORKSHOP',
      'Hi {{FIRSTNAME}}, reserve your seat for our live 3D printing workshop',
      [
        'Want to turn a single 3D printer into a profitable home-based product business? Join our upcoming live online workshop.',
        'In this session, we cover machine selection, designing winning products with AI, calculating per-unit profit margins, and finding your first paying customers.',
        'Seats are limited—save your spot now so you do not miss the live Q&amp;A.',
      ],
      'Reserve My Workshop Seat',
      'https://3dmillionaire.in/workshop',
    ),
  },
  {
    slug: 'workshop-reminder',
    name: 'Workshop Reminder',
    category: 'Workshop Marketing',
    subject: 'Reminder: Your 3D Printing Business Workshop is coming up',
    html_body: wrapEmailHtml(
      'WORKSHOP REMINDER',
      'Hi {{FIRSTNAME}}, we go live soon!',
      [
        'This is a quick reminder that the <strong>Start Your Own 3D Printing Business From Home</strong> live workshop is coming up.',
        'Join 10 minutes early with a notebook ready so you can follow along with the unit-costing breakdown and product selection walkthrough.',
        'Be sure to join the workshop WhatsApp community if you have not already.',
      ],
      'View Workshop Details',
      'https://3dmillionaire.in/workshop',
    ),
  },
  {
    slug: 'post-workshop-followup',
    name: 'Post-Workshop Follow-Up',
    category: 'Workshop Marketing',
    subject: 'Next steps after the 3D Printing Business Workshop',
    html_body: wrapEmailHtml(
      'FOLLOW-UP',
      'Thanks for joining us, {{FIRSTNAME}}!',
      [
        'Whether you attended live or had to step away, here is your roadmap to launching your 3D printing brand.',
        'Inside the full <strong>3D Printing Millionaire</strong> program, you get 6 hours of step-by-step modules, print-cost calculators, STL diagnostics, and community access.',
        'Ready to take the next step and build your product line from home?',
      ],
      'Explore 3D Printing Millionaire',
      'https://3dmillionaire.in/',
    ),
  },
  {
    slug: 'course-introduction',
    name: 'Course Introduction',
    category: 'Course Marketing',
    subject: 'Inside 3D Printing Millionaire: From 1 Printer to a Brand',
    html_body: wrapEmailHtml(
      'COURSE OVERVIEW',
      'Hi {{FIRSTNAME}}, see how 3D Printing Millionaire works',
      [
        'Building a profitable 3D printing business is not about printing random trinkets—it is about solving real customer needs with repeatable unit economics.',
        'In <strong>3D Printing Millionaire</strong>, you learn product research, printer setup, AI-assisted design workflows, packaging, pricing, and customer acquisition.',
        'Click below to review the full curriculum and enroll.',
      ],
      'View Course Curriculum',
      'https://3dmillionaire.in/',
    ),
  },
  {
    slug: 'course-promotional-offer',
    name: 'Course Promotional Offer',
    category: 'Course Marketing',
    subject: 'Special Enrollment Access: 3D Printing Millionaire',
    html_body: wrapEmailHtml(
      'SPECIAL OFFER',
      'Hi {{FIRSTNAME}}, your enrollment window is open',
      [
        'For a limited time, you can join <strong>3D Printing Millionaire</strong> with full lifetime access, business calculators, launchpad tools, and our maker community.',
        'Lock in your spot today and start building your first profitable 3D-printed product catalog this week.',
      ],
      'Enroll Now',
      'https://3dmillionaire.in/',
    ),
  },
  {
    slug: 'educational-newsletter',
    name: 'Educational Newsletter',
    category: 'Lead Nurturing',
    subject: '3D Maker Dispatch: Designing Products Customers Actually Buy',
    html_body: wrapEmailHtml(
      'MAKER DISPATCH',
      'Hi {{FIRSTNAME}}, this week in 3D printing business',
      [
        'Most beginners start by asking “which printer should I buy?” Instead, start by asking “what problem can I solve for ₹499–₹1,499?”',
        'High-margin niches like desk organization, custom home fixtures, and creator accessories let a single desktop printer generate healthy daily profit.',
        'Try our free Print Cost &amp; Studio tools inside the academy to test your next product idea.',
      ],
      'Open Free 3D Tools',
      'https://3dmillionaire.in/tools',
    ),
  },
  {
    slug: 'new-course-announcement',
    name: 'New Course Announcement',
    category: 'Course Marketing',
    subject: 'New Training Released inside 3D Printing Millionaire',
    html_body: wrapEmailHtml(
      'NEW RELEASE',
      'Hi {{FIRSTNAME}}, new modules are live!',
      [
        'We have added fresh practical training and workflow upgrades to help you design, cost, and sell 3D-printed products faster.',
        'Log in to your learning workspace to explore the latest lessons and updated resources.',
      ],
      'Go to My Learning',
      'https://3dmillionaire.in/login?next=/app/learning',
    ),
  },
  {
    slug: 'student-re-engagement',
    name: 'Student Re-engagement',
    category: 'Re-Engagement',
    subject: 'Still thinking about starting your 3D printing brand, {{FIRSTNAME}}?',
    html_body: wrapEmailHtml(
      'CHECK-IN',
      'Pick up right where you left off, {{FIRSTNAME}}',
      [
        'Starting a product business can feel overwhelming when you are figuring out printers, materials, and pricing on your own.',
        'We built <strong>3D Printing Millionaire</strong> and our free maker tools to give you a clear, repeatable playbook from day one.',
        'Come back and explore the tools or join our next live session.',
      ],
      'Explore Programs & Tools',
      'https://3dmillionaire.in/courses',
    ),
  },
  {
    slug: '3d-printing-business-tips',
    name: '3D Printing Business Tips',
    category: 'Lead Nurturing',
    subject: '3 Pricing Mistakes New 3D Printing Sellers Make',
    html_body: wrapEmailHtml(
      'BUSINESS TIPS',
      'Hi {{FIRSTNAME}}, protect your margins on every print',
      [
        '1. <strong>Forgetting failure rates &amp; electricity:</strong> Always factor a 5–10% print failure buffer and machine depreciation into every quote.',
        '2. <strong>Pricing by filament weight alone:</strong> Print time is your real bottleneck—price by printer-hour capacity.',
        '3. <strong>Skipping packaging &amp; finishing:</strong> Clean presentation lets you charge brand prices instead of commodity prices.',
      ],
      'Try the Print Cost Calculator',
      'https://3dmillionaire.in/tools',
    ),
  },
  {
    slug: 'custom-marketing-email',
    name: 'Custom Marketing Email',
    category: 'Custom',
    subject: 'An update from 3D Printing Millionaire',
    html_body: wrapEmailHtml(
      'ANNOUNCEMENT',
      'Hi {{FIRSTNAME}},',
      [
        'Write your custom announcement or campaign message here.',
        'You can personalize with ManyReach variables like {{FIRSTNAME}} and include direct links to your course or workshop.',
      ],
      'Visit 3D Printing Millionaire',
      'https://3dmillionaire.in/',
    ),
  },
];
