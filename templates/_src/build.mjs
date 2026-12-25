// Generates the starter templates (run: node templates/_src/build.mjs).
//   templates/sites/<id>/   a whole starter site (settings, menus, header, footer, pages, logo)
//   templates/pages/<id>.json   a single page you can add to any site
// The copy is made-up and the pictures are Placeholder elements, so nothing here needs real images.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { intranetPages } from './intranet.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let n = 0;
const reset = () => {
  n = 0;
};
const id = () => `t${(++n).toString(36)}`;
const el = (type, props = {}, children = []) => ({
  id: id(),
  type,
  props: type === 'panel' && props.title && !props.title_element ? { ...props, title_element: 'h2' } : props,
  children,
});

// building blocks
const H = (title, o = {}) => el('headline', { title, title_element: 'h2', ...o });
const T = (content, o = {}) => el('text', { content, ...o });
const P = (title, note = '', ratio = '16-9', o = {}) => el('placeholder', { title, note, ratio, frame: true, ...o });
const BTN = (...b) =>
  el(
    'button',
    { margin: 'default' },
    b.map(([content, link, style = 'primary']) => el('button_item', { content, link, style })),
  );
const COL = (kids, o = {}) => el('column', { width_default: '1-1', ...o }, kids);
const ROW = (cols, o = {}) => el('row', o, cols);
const SEC = (rows, o = {}) => el('section', { style: '', padding: 'large', ...o }, rows);
const centered = (kids, o = {}, rowWidth = 'small') => SEC([ROW([COL(kids, { text_align: 'center' })], { width: rowWidth })], o);

const intro = (title, lead) => [
  ...(title ? [H(title, { text_align: 'center' })] : []),
  ...(lead ? [T(lead, { text_align: 'center', text_color: '', color: 'muted' })] : []),
];

const feature = (icon, title, text) => [
  el('icon', { icon, ratio: '2', color: 'primary' }),
  el('headline', { title, title_element: 'h2', style: 'h4', margin: 'small' }),
  T(text, { color: 'muted' }),
];
const featureGrid = (title, lead, items, o = {}) =>
  SEC(
    [
      ...(title ? [ROW([COL(intro(title, lead), { text_align: 'center' })], { width: 'small' })] : []),
      ROW(
        items.map((f) => COL(feature(...f), { width_medium: items.length === 4 ? '1-4' : '1-3', width_small: '1-2' })),
        { column_gap: 'large', row_gap: 'large' },
      ),
    ],
    { padding: 'large', ...o },
  );

const steps = (title, items) =>
  SEC(
    [
      ROW([COL(intro(title), { text_align: 'center' })], { width: 'small' }),
      ROW(
        items.map(([t, x], i) =>
          COL(
            [
              el('headline', {
                title: String(i + 1).padStart(2, '0'),
                title_element: 'div',
                style: 'heading-medium',
                color: 'primary',
                margin: 'remove',
              }),
              el('headline', { title: t, title_element: 'h3', style: 'h4', margin: 'small' }),
              T(x, { color: 'muted' }),
            ],
            { width_medium: '1-3' },
          ),
        ),
        { column_gap: 'large' },
      ),
    ],
    { style: 'muted', padding: 'large' },
  );

const split = (title, text, bullets, ph, { reverse = false, style = '', cta } = {}) =>
  SEC(
    [
      ROW(
        [
          COL(
            [
              H(title, { title_element: 'h2' }),
              T(text),
              ...(bullets
                ? [
                    el(
                      'list',
                      { style: 'bullet', margin: 'default' },
                      bullets.map((c) => el('list_item', { content: c })),
                    ),
                  ]
                : []),
              ...(cta ? [BTN(cta)] : []),
            ],
            { width_medium: '1-2', vertical_align: 'middle', order_first: reverse },
          ),
          COL([ph], { width_medium: '1-2' }),
        ],
        { column_gap: 'large', vertical_align: 'middle' },
      ),
    ],
    { style, padding: 'large' },
  );

const stats = (items) =>
  SEC(
    [
      ROW(
        items.map(([v, l]) =>
          COL(
            [
              el('headline', {
                title: v,
                title_element: 'div',
                style: 'heading-large',
                color: 'primary',
                margin: 'remove',
                text_align: 'center',
              }),
              T(l, { text_align: 'center', color: 'muted' }),
            ],
            { width_medium: `1-${items.length}`, width_small: '1-2' },
          ),
        ),
        { column_gap: 'large' },
      ),
    ],
    { padding: 'default' },
  );

const quotes = (title, items) =>
  SEC(
    [
      ROW([COL(intro(title), { text_align: 'center' })], { width: 'small' }),
      ROW(
        items.map(([q, who, role]) =>
          COL(
            [
              el('panel', {
                title: '',
                content: `<p>“${q}”</p><p class="uk-text-meta">${who}, ${role}</p>`,
                style: 'card-default',
                padding: '',
              }),
            ],
            { width_medium: '1-3' },
          ),
        ),
        { column_gap: 'medium', match: true },
      ),
    ],
    { style: 'muted', padding: 'large' },
  );

const cta = (title, text, buttons, o = {}) =>
  centered([H(title, { title_element: 'h2' }), T(text, { text_size: 'lead' }), BTN(...buttons)], {
    style: 'primary',
    padding: 'large',
    text_color: 'light',
    ...o,
  });

const faq = (title, items) =>
  SEC(
    [
      ROW(
        [
          COL([
            ...intro(title),
            el(
              'accordion',
              { open_first: true, collapsible: true },
              items.map(([q, a]) => el('accordion_item', { title: q, content: `<p>${a}</p>` })),
            ),
          ]),
        ],
        { width: 'small' },
      ),
    ],
    { padding: 'large' },
  );

const tier = (name, price, per, blurb, feats, link, featured) =>
  el('panel', {
    title: name,
    meta: `${price} ${per}`,
    content: `<p>${blurb}</p><ul class="uk-list uk-list-divider">${feats.map((f) => `<li>${f}</li>`).join('')}</ul>`,
    link,
    link_text: featured ? 'Start free trial' : 'Choose plan',
    style: featured ? 'card-primary' : 'card-default',
    link_style: featured ? 'default' : 'primary',
  });
const pricing = (title, lead, tiers) =>
  SEC(
    [
      ROW([COL(intro(title, lead), { text_align: 'center' })], { width: 'small' }),
      ROW(
        tiers.map((t) => COL([t], { width_medium: '1-3' })),
        { column_gap: 'medium', match: true, width: 'large' },
      ),
    ],
    { padding: 'large' },
  );

const person = (name, role) => [
  P(`Photo: ${name}`, '', '1-1', { frame: false }),
  el('headline', { title: name, title_element: 'h2', style: 'h5', margin: 'small' }),
  T(role, { color: 'muted', margin: 'remove' }),
];
const team = (title, lead, people) =>
  SEC(
    [
      ROW([COL(intro(title, lead), { text_align: 'center' })], { width: 'small' }),
      ROW(
        people.map(([a, b]) => COL(person(a, b), { width_medium: '1-4', width_small: '1-2' })),
        { column_gap: 'medium', row_gap: 'large' },
      ),
    ],
    { padding: 'large' },
  );

const projects = (items, per = '1-3') =>
  SEC(
    [
      ROW(
        items.map(([t, kind]) =>
          COL(
            [
              P(`Project image`, '', '4-3', { frame: false }),
              el('headline', { title: t, title_element: 'h2', style: 'h5', margin: 'small' }),
              T(kind, { color: 'muted', margin: 'remove' }),
            ],
            { width_medium: per, width_small: '1-2' },
          ),
        ),
        { column_gap: 'medium', row_gap: 'large' },
      ),
    ],
    { padding: 'large' },
  );

const page = (title, description, layout, extra = {}) => ({ title, description, layout, ...extra });
const pageHeader = (title, lead) =>
  centered([el('headline', { title, title_element: 'h1', style: 'heading-large' }), ...(lead ? [T(lead, { text_size: 'lead' })] : [])], {
    style: 'muted',
    padding: 'large',
  });

const contactBlock = (extra = []) =>
  SEC(
    [
      ROW(
        [
          COL(
            [
              H('Send us a message', { title_element: 'h2' }),
              T('Tell us a little about what you need and we will get back to you within one working day.'),
              BTN(['Email {{email}}', 'mailto:{{email}}']),
            ],
            { width_medium: '1-2' },
          ),
          COL(
            [
              H('Where to find us', { title_element: 'h2' }),
              el('description_list', { style: 'divider' }, [
                el('description_list_item', { title: 'Email', content: '{{email}}' }),
                el('description_list_item', { title: 'Phone', content: '{{phone}}' }),
                el('description_list_item', { title: 'Address', content: '{{address}}' }),
                ...extra,
              ]),
            ],
            { width_medium: '1-2' },
          ),
        ],
        { column_gap: 'large' },
      ),
    ],
    { padding: 'large' },
  );

// page library (each can be a standalone page template)
const PAGES = {
  'home-product': {
    name: 'Home: product launch',
    description: 'Hero with a screenshot, feature grid, how it works, quotes and a call to action.',
    slug: 'index',
    build: () =>
      page('Home', 'The product that makes your day shorter.', [
        SEC(
          [
            ROW(
              [
                COL(
                  [
                    el('headline', { title: 'Do more of what matters, with less busywork', title_element: 'h1', style: 'heading-large' }),
                    T('{{company}} brings your plans, files and teammates into one calm place, so nothing slips through the cracks.', {
                      text_size: 'lead',
                    }),
                    BTN(['Start free trial', '/pricing', 'default'], ['See how it works', '/features', 'text']),
                  ],
                  { width_medium: '1-2', vertical_align: 'middle' },
                ),
                COL([P('Product screenshot', 'App window, 2000 x 1097', 'app')], { width_medium: '1-2' }),
              ],
              { column_gap: 'large', vertical_align: 'middle' },
            ),
          ],
          { style: 'primary', text_color: 'light', padding: 'large' },
        ),
        centered(
          [
            T('Trusted by teams at', { color: 'muted', text_align: 'center', margin: 'small' }),
            T(
              '<strong>Acme</strong> &nbsp;·&nbsp; <strong>Globex</strong> &nbsp;·&nbsp; <strong>Initech</strong> &nbsp;·&nbsp; <strong>Umbrella</strong> &nbsp;·&nbsp; <strong>Hooli</strong>',
              { color: 'muted', text_align: 'center' },
            ),
          ],
          { padding: 'small' },
          'default',
        ),
        featureGrid('Everything in one place', 'Simple tools that work together, so you can stop switching tabs.', [
          ['bolt', 'Fast by design', 'Open, search and share in a blink. Nothing to wait for.'],
          ['lock', 'Private by default', 'Your work stays yours, protected with sensible defaults.'],
          ['users', 'Built for teams', 'Invite people, assign work and see progress at a glance.'],
          ['cloud-upload', 'Always in sync', 'Start on your laptop, finish on your phone.'],
          ['settings', 'Make it yours', 'Flexible settings that fit the way you already work.'],
          ['world', 'Works anywhere', 'Online or off, wherever you happen to be.'],
        ]),
        steps('How it works', [
          ['Create', 'Start with a template or a blank page in a few clicks.'],
          ['Collaborate', 'Invite your team and work on it together, live.'],
          ['Ship', 'Publish or share when it is ready. That is it.'],
        ]),
        quotes('People like it', [
          ['It replaced three tools for us and everyone actually uses it.', 'Maya Chen', 'Operations lead'],
          ['Setup took an afternoon. We have not looked back.', 'Jonas Weber', 'Founder'],
          ['Calm, quick and easy to explain to new hires.', 'Priya Nair', 'Product manager'],
        ]),
        cta('Ready when you are', 'Free for 14 days. No credit card needed.', [['Start free trial', '/pricing', 'default']]),
      ]),
  },

  'home-studio': {
    name: 'Home: studio portfolio',
    description: 'Big statement hero, selected work grid, services and a contact call to action.',
    slug: 'index',
    build: () =>
      page('Home', 'An independent design studio.', [
        SEC(
          [
            ROW([
              COL(
                [
                  el('headline', {
                    title: 'We design brands and websites with a point of view.',
                    title_element: 'h1',
                    style: 'heading-xlarge',
                  }),
                  T('{{company}} is a small studio making thoughtful identities, sites and products for people we believe in.', {
                    text_size: 'lead',
                    color: 'muted',
                  }),
                  BTN(['See our work', '/work', 'primary'], ['Get in touch', '/contact', 'text']),
                ],
                { width_medium: '2-3' },
              ),
            ]),
          ],
          { padding: 'xlarge' },
        ),
        projects([
          ['Harbor Coffee Roasters', 'Brand identity'],
          ['Fieldnotes App', 'Product design'],
          ['Lumen Architects', 'Website'],
          ['The Night Library', 'Packaging'],
          ['Oak & Ember', 'Brand identity'],
          ['Meridian Health', 'Website'],
        ]),
        SEC(
          [
            ROW(
              [
                COL([el('headline', { title: 'What we do', title_element: 'h2' })], { width_medium: '1-3' }),
                COL(
                  [
                    el(
                      'list',
                      { style: 'hyphen', size: 'large', divider: true },
                      ['Brand strategy and identity', 'Websites and web apps', 'Packaging and print', 'Art direction and photography'].map(
                        (c) => el('list_item', { content: c }),
                      ),
                    ),
                  ],
                  { width_medium: '2-3' },
                ),
              ],
              { column_gap: 'large' },
            ),
          ],
          { style: 'muted', padding: 'large' },
        ),
        stats([
          ['12', 'years in practice'],
          ['140+', 'projects shipped'],
          ['9', 'awards'],
          ['4', 'people, one dog'],
        ]),
        cta(
          'Have a project in mind?',
          'We take on a handful of new projects each quarter.',
          [['Start a conversation', '/contact', 'default']],
          { style: 'secondary' },
        ),
      ]),
  },

  'home-business': {
    name: 'Home: small business',
    description: 'Friendly hero with a booking button, services, reasons to choose you, hours and reviews.',
    slug: 'index',
    build: () =>
      page('Home', 'Friendly, reliable local service.', [
        SEC(
          [
            ROW(
              [
                COL(
                  [
                    el('headline', { title: 'Honest work, done right the first time', title_element: 'h1', style: 'heading-large' }),
                    T('{{tagline}} Serving the neighborhood for over 15 years.', { text_size: 'lead' }),
                    BTN(['Book a visit', '/contact', 'default'], ['Call {{phone}}', 'tel:{{phone}}', 'text']),
                  ],
                  { width_medium: '1-2', vertical_align: 'middle' },
                ),
                COL([P('Team photo', 'Friendly photo of the team at work', '3-2')], { width_medium: '1-2' }),
              ],
              { column_gap: 'large', vertical_align: 'middle' },
            ),
          ],
          { style: 'secondary', text_color: 'light', padding: 'large' },
        ),
        featureGrid('Our services', 'Everything you need, from a quick fix to a full project.', [
          ['home', 'Residential', 'Careful, tidy work in your home, on your schedule.'],
          ['settings', 'Maintenance', 'Regular visits to keep small problems small.'],
          ['future', 'Emergency call-outs', 'Same-day help when something cannot wait.'],
        ]),
        split(
          'Why neighbors choose us',
          'We show up on time, explain the options in plain language and leave things cleaner than we found them.',
          ['Free, no-pressure quotes', 'Fully licensed and insured', 'Fixed prices, no surprises'],
          P('Work in progress', 'Photo of a finished job', '4-3'),
          { style: 'muted' },
        ),
        SEC(
          [
            ROW(
              [
                COL(
                  [
                    H('Opening hours', { title_element: 'h2' }),
                    el(
                      'description_list',
                      { style: 'divider' },
                      [
                        ['Monday to Friday', '8:00 to 17:30'],
                        ['Saturday', '9:00 to 14:00'],
                        ['Sunday', 'Closed'],
                      ].map(([a, b]) => el('description_list_item', { title: a, content: b })),
                    ),
                  ],
                  { width_medium: '1-2' },
                ),
                COL([H('Find us', { title_element: 'h2' }), T('{{address}}'), P('Map', 'Embed a map here', '4-3')], {
                  width_medium: '1-2',
                }),
              ],
              { column_gap: 'large' },
            ),
          ],
          { padding: 'large' },
        ),
        quotes('What customers say', [
          ['Quick, friendly and the price was exactly what they quoted.', 'Anna R.', 'homeowner'],
          ['They arrived within the hour and fixed it properly.', 'Tom H.', 'landlord'],
          ['Third time using them. Never disappointed.', 'Sara L.', 'customer'],
        ]),
        cta('Need a hand?', 'Get in touch for a free, no-obligation quote.', [['Request a quote', '/contact', 'default']]),
      ]),
  },

  features: {
    name: 'Features',
    description: 'Alternating feature sections with screenshots.',
    slug: 'features',
    build: () =>
      page('Features', 'What {{company}} can do.', [
        pageHeader('Features', 'Everything you need to plan, build and share.'),
        split(
          'Plan without the chaos',
          'Turn loose ideas into clear plans. Boards, lists and timelines all show the same work, so everyone sees the same picture.',
          ['Boards, lists and timelines', 'Reminders that are not annoying', 'Templates for repeat work'],
          P('Screenshot: planning', '', '4-3'),
        ),
        split(
          'Work together, live',
          'Comment, assign and edit side by side. No more version-of-the-file-final-v2.',
          ['Real-time editing', 'Comments and mentions', 'Roles and permissions'],
          P('Screenshot: collaboration', '', '4-3'),
          { reverse: true, style: 'muted' },
        ),
        split(
          'Share when it is ready',
          'Publish a page, send a link or export a file. You decide who sees what, and for how long.',
          ['Share links with passwords', 'Export to PDF and CSV', 'Activity history'],
          P('Screenshot: sharing', '', '4-3'),
        ),
        featureGrid(
          'And plenty more',
          '',
          [
            ['bell', 'Notifications', 'Only the ones you actually want.'],
            ['search', 'Powerful search', 'Find anything in a few keystrokes.'],
            ['database', 'Integrations', 'Connect the tools you already use.'],
          ],
          { style: 'muted' },
        ),
        cta('See it for yourself', 'Free for 14 days. No credit card needed.', [['Start free trial', '/pricing', 'default']]),
      ]),
  },

  pricing: {
    name: 'Pricing',
    description: 'Three plan cards with a featured plan, plus a short FAQ.',
    slug: 'pricing',
    build: () =>
      page('Pricing', 'Simple, honest pricing.', [
        pageHeader('Pricing', 'Start free. Upgrade when you are ready. Cancel any time.'),
        pricing('', '', [
          tier(
            'Starter',
            '$0',
            '/ month',
            'For trying things out.',
            ['1 project', 'Basic features', 'Community support'],
            '/contact',
            false,
          ),
          tier(
            'Pro',
            '$12',
            '/ month',
            'For individuals and small teams.',
            ['Unlimited projects', 'All features', 'Priority support', 'Version history'],
            '/contact',
            true,
          ),
          tier(
            'Team',
            '$29',
            '/ month',
            'For growing companies.',
            ['Everything in Pro', 'Roles and permissions', 'Single sign-on', 'Dedicated onboarding'],
            '/contact',
            false,
          ),
        ]),
        faq('Pricing questions', [
          ['Can I change plans later?', 'Yes. Upgrade or downgrade whenever you like, and we will adjust the next invoice.'],
          ['Is there a free trial?', 'Every paid plan starts with a 14 day trial. No credit card needed.'],
          ['Do you offer discounts?', 'Yes, for non-profits, students and annual billing. Just ask.'],
        ]),
      ]),
  },

  faq: {
    name: 'FAQ',
    description: 'A header and an accordion of questions.',
    slug: 'faq',
    build: () =>
      page('FAQ', 'Answers to common questions.', [
        pageHeader('Frequently asked questions', 'Cannot find what you need? Get in touch and we will help.'),
        faq('', [
          ['How do I get started?', 'Create an account, pick a template and you are up and running in a few minutes.'],
          ['Can I import my existing work?', 'Yes. You can import from the most common formats, and our team can help with larger moves.'],
          ['Is my data safe?', 'We encrypt your data in transit and at rest, and you can export or delete it whenever you like.'],
          ['What if I need help?', 'Email us any time. We reply within one working day, usually much sooner.'],
          ['Can I cancel?', 'Of course. There are no contracts, and you can cancel in a couple of clicks.'],
        ]),
        cta('Still have questions?', 'We are happy to help.', [['Contact us', '/contact', 'default']]),
      ]),
  },

  about: {
    name: 'About',
    description: 'Story, values and a short team section.',
    slug: 'about',
    build: () =>
      page('About', 'About {{company}}.', [
        pageHeader('About {{company}}', 'A small team with a simple idea.'),
        split(
          'Our story',
          'We started {{company}} because we were tired of doing things the hard way. What began as a side project is now a company that customers rely on every day.',
          null,
          P('Team photo', '', '3-2'),
        ),
        featureGrid(
          'What we believe',
          '',
          [
            ['heart', 'People first', 'Good work comes from people who feel looked after.'],
            ['check', 'Do it properly', 'We would rather do fewer things and do them well.'],
            ['world', 'Be a good neighbor', 'We care about the community around us.'],
          ],
          { style: 'muted' },
        ),
        team('Meet the team', '', [
          ['Alex Morgan', 'Founder'],
          ['Sam Rivera', 'Design lead'],
          ['Jordan Lee', 'Engineering'],
          ['Taylor Kim', 'Customer care'],
        ]),
        cta('Want to work with us?', 'We would love to hear from you.', [['Get in touch', '/contact', 'default']]),
      ]),
  },

  services: {
    name: 'Services',
    description: 'Service cards, a process and a call to action.',
    slug: 'services',
    build: () =>
      page('Services', 'What we do.', [
        pageHeader('Our services', 'Clear scope, fair prices and no surprises.'),
        SEC(
          [
            ROW(
              [
                ['Consultation', 'A short session to understand what you need and recommend the best way forward.', 'From $90'],
                ['Standard service', 'Our most popular option, covering everything for a typical job.', 'From $240'],
                ['Full project', 'Planned and managed from start to finish, with a single point of contact.', 'Custom quote'],
              ].map(([t, x, p]) =>
                COL(
                  [
                    el('panel', {
                      title: t,
                      meta: p,
                      content: `<p>${x}</p>`,
                      link: '/contact',
                      link_text: 'Ask about this',
                      style: 'card-default',
                    }),
                  ],
                  { width_medium: '1-3' },
                ),
              ),
              { column_gap: 'medium', match: true },
            ),
          ],
          { padding: 'large' },
        ),
        steps('How we work', [
          ['Talk', 'We listen first and ask plenty of questions.'],
          ['Quote', 'You get a clear, fixed price in writing.'],
          ['Deliver', 'We do the work and check in along the way.'],
        ]),
        cta('Ready to book?', 'Request a free quote today.', [['Request a quote', '/contact', 'default']]),
      ]),
  },

  work: {
    name: 'Portfolio / work',
    description: 'A grid of project cards with image placeholders.',
    slug: 'work',
    build: () =>
      page('Work', 'Selected projects.', [
        pageHeader('Selected work', 'A few things we are proud of.'),
        projects([
          ['Harbor Coffee Roasters', 'Brand identity'],
          ['Fieldnotes App', 'Product design'],
          ['Lumen Architects', 'Website'],
          ['The Night Library', 'Packaging'],
          ['Oak & Ember', 'Brand identity'],
          ['Meridian Health', 'Website'],
          ['Kite & Co.', 'Campaign'],
          ['Salt Studio', 'Website'],
          ['Bright Pantry', 'Packaging'],
        ]),
        cta('Like what you see?', 'Tell us about your project.', [['Start a conversation', '/contact', 'default']], { style: 'secondary' }),
      ]),
  },

  team: {
    name: 'Team',
    description: 'A grid of team members with photo placeholders.',
    slug: 'team',
    build: () =>
      page('Team', 'Meet the team.', [
        pageHeader('The team', 'The people behind {{company}}.'),
        team('', '', [
          ['Alex Morgan', 'Founder'],
          ['Sam Rivera', 'Design lead'],
          ['Jordan Lee', 'Engineering'],
          ['Taylor Kim', 'Customer care'],
          ['Casey Patel', 'Operations'],
          ['Robin Ellis', 'Marketing'],
          ['Drew Ortiz', 'Support'],
          ['Quinn Baker', 'Finance'],
        ]),
      ]),
  },

  contact: {
    name: 'Contact',
    description: 'Contact details, opening hours and an email button.',
    slug: 'contact',
    build: () =>
      page('Contact', 'Get in touch.', [
        pageHeader('Contact us', 'We usually reply within one working day.'),
        contactBlock([el('description_list_item', { title: 'Hours', content: 'Mon to Fri, 9:00 to 17:00' })]),
        SEC([ROW([COL([P('Map', 'Embed a map of your location here', '16-9')])], { width: 'large' })], {
          padding: 'default',
          remove_top: true,
        }),
      ]),
  },

  legal: {
    name: 'Plain legal text',
    description: 'A plain text page for terms or similar. For privacy, use the privacy policy starter.',
    slug: 'privacy',
    build: () =>
      page('Privacy policy', 'How we handle your information.', [
        pageHeader('Privacy policy', 'Last updated: {{year}}'),
        SEC(
          [
            ROW(
              [
                COL([
                  T(
                    '<h2>What we collect</h2><p>This is placeholder text. Replace it with a description of the information you collect, such as contact details sent through your forms.</p><h2>How we use it</h2><p>Explain how you use that information, who you share it with and how long you keep it.</p><h2>Your choices</h2><p>Explain how people can ask to see, correct or delete their information.</p><h2>Contact</h2><p>Questions? Email <a href="mailto:{{email}}">{{email}}</a>.</p>',
                  ),
                ]),
              ],
              { width: 'small' },
            ),
          ],
          { padding: 'large' },
        ),
      ]),
  },

  privacy: {
    name: 'Privacy policy (starter)',
    description: 'A plain-language privacy policy to edit. You must review and edit it before it can be saved.',
    slug: 'privacy',
    build: () =>
      page(
        'Privacy policy',
        'How {{company}} handles your information.',
        [
          pageHeader('Privacy policy', 'Last updated: {{year}}'),
          SEC(
            [
              ROW(
                [
                  COL([
                    el('panel', {
                      title: 'Read this before you publish',
                      title_element: 'h2',
                      style: 'card-default',
                      content:
                        '<p><strong>This is a generic starting point, not legal advice.</strong> It cannot know what your site actually does. Read every section, replace everything marked <mark>[like this]</mark> with the truth about your site, delete what does not apply, and add anything that is missing. If your site collects personal information beyond a simple contact email, or you are unsure what the law requires of you, ask a qualified professional. By publishing this page you take responsibility for what it says. Delete this box when you are done.</p>',
                    }),
                    T(
                      '<h2>Who we are</h2><p>This website is run by {{company}}. You can reach us at <a href="mailto:{{email}}">{{email}}</a>. <mark>[Add your legal name, postal address and, if you have one, a company or registration number.]</mark></p>' +
                        "<h2>What information we collect</h2><p>We try to collect as little as we can. Depending on how you use this site, that may include:</p><ul><li><strong>Information you send us.</strong> If you email us or use a contact form, we receive your name, email address and whatever you choose to write. <mark>[Remove or change this if you have no contact form or email link.]</mark></li><li><strong>Basic visit statistics.</strong> We count visits to understand which pages are useful. <mark>[Name your analytics tool, for example GoatCounter, and describe what it records. Say whether it uses cookies and whether it stores IP addresses. Check the tool's own privacy documentation so this is accurate.]</mark></li><li><strong>Technical information.</strong> Our web host may keep standard server logs, such as your IP address, browser type and the pages requested, for security and to keep the site running. <mark>[Name your host and say how long logs are kept, if you know.]</mark></li></ul>" +
                        '<h2>Cookies and similar technologies</h2><p><mark>[Choose one and delete the other.]</mark></p><p><mark>[Option A:]</mark> This site does not set cookies or store anything on your device.</p><p><mark>[Option B:]</mark> This site uses the following cookies or similar storage: <mark>[list each one, what it is for and how long it lasts]</mark>. You can change or withdraw your choice at any time using the cookie settings link in the footer.</p>' +
                        '<h2>How we use your information</h2><ul><li>To reply to your messages and provide what you asked for.</li><li>To understand how the site is used and improve it.</li><li>To keep the site secure and working.</li></ul><p>We do not sell your personal information. <mark>[Change this if it is not true.]</mark></p>' +
                        '<h2>Why we are allowed to use it (the legal basis)</h2><p>If the GDPR applies to you, we rely on: your <strong>consent</strong> (where we ask for it), our <strong>legitimate interests</strong> in running and improving a simple website, and <strong>steps you ask us to take</strong> before or under an agreement with us. <mark>[Remove this section if it does not apply to your audience, or confirm it with a professional.]</mark></p>' +
                        '<h2>Who we share it with</h2><p>We share information only with services that help us run the site, and only as needed: <mark>[list your web host, analytics tool, email provider and any others]</mark>. We may also share information if the law requires it.</p>' +
                        '<h2>Where your information is stored</h2><p><mark>[Say where your host and tools are based. If information leaves the European Economic Area or the UK, say what protections apply.]</mark></p>' +
                        '<h2>How long we keep it</h2><p>We keep messages for as long as we need them to deal with your request, and then delete them. <mark>[Give a real period, for example 12 months, and any other retention times.]</mark></p>' +
                        '<h2>Your rights</h2><p>Depending on where you live, you may have the right to ask us to: see the information we hold about you, correct it, delete it, restrict or object to how we use it, give it to you in a portable format, and withdraw consent you have given. To use any of these rights, email <a href="mailto:{{email}}">{{email}}</a>. You also have the right to complain to your local data protection authority.</p>' +
                        '<h2>Other websites and embedded content</h2><p>This site may link to other websites or embed content such as videos or maps. Those services have their own privacy practices, and we are not responsible for them. <mark>[List any embeds you use, or delete this section.]</mark></p>' +
                        '<h2>Children</h2><p>This site is not aimed at children under 16 and we do not knowingly collect their information.</p>' +
                        '<h2>Security</h2><p>We take reasonable steps to protect information, but no website or email can be guaranteed to be completely secure.</p>' +
                        '<h2>Changes to this policy</h2><p>If we change this policy we will update the date at the top of the page.</p>' +
                        '<h2>Contact</h2><p>Questions about this policy or your information? Email <a href="mailto:{{email}}">{{email}}</a>.</p>',
                    ),
                  ]),
                ],
                { width: 'small' },
              ),
            ],
            { padding: 'large' },
          ),
        ],
        { review: true },
      ),
  },

  accessibility: {
    name: 'Accessibility statement (starter)',
    description: 'A plain-language accessibility statement to edit. You must review and edit it before it can be saved.',
    slug: 'accessibility',
    build: () =>
      page(
        'Accessibility statement',
        'How {{company}} works to make this site accessible.',
        [
          pageHeader('Accessibility statement', 'Last updated: {{year}}'),
          SEC(
            [
              ROW(
                [
                  COL([
                    el('panel', {
                      title: 'Read this before you publish',
                      title_element: 'h2',
                      style: 'card-default',
                      content:
                        '<p><strong>This is a generic starting point, not legal advice.</strong> It must only say what is true. Run the Accessibility scan, try the site with only a keyboard and a screen reader, then replace everything marked <mark>[like this]</mark>. Do not claim a conformance level you have not checked. Some countries and sectors require a specific statement format; ask a qualified professional if that may apply to you. Delete this box when you are done.</p>',
                    }),
                    T(
                      '<h2>Our commitment</h2><p>{{company}} wants everyone to be able to use this website, including people who use screen readers, keyboards, voice control or magnification, and people with low vision, color blindness, hearing loss or cognitive differences. <mark>[Add anything specific you do.]</mark></p>' +
                        '<h2>Standard we aim for</h2><p>We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2, level AA. <mark>[Say how you checked: automatic scans, keyboard testing, screen reader testing, an outside audit. Say when.]</mark></p>' +
                        '<h2>What we do</h2><ul><li>Use headings, lists, landmarks and a skip link so the page can be navigated by structure.</li><li>Give images text descriptions, or mark them as decorative.</li><li>Keep text and background colors at a readable contrast.</li><li>Make menus, tabs, accordions and dialogs usable with a keyboard.</li><li>Let people pause moving content, and respect the setting for reduced motion.</li><li>Make the layout adapt to different screen sizes and zoom levels.</li></ul><p><mark>[Delete anything that is not true for your site.]</mark></p>' +
                        '<h2>Known limitations</h2><p>Despite our efforts, some parts of this site may not yet be fully accessible. <mark>[List what you know about, for example older PDF files, embedded videos without captions, or third-party widgets, and what you plan to do about each.]</mark></p>' +
                        '<h2>Third-party content</h2><p>Some content, such as embedded maps, videos or forms, comes from other providers and may not meet the same standard. <mark>[List what you embed, or delete this section.]</mark></p>' +
                        '<h2>Tell us about a problem</h2><p>If you cannot use part of this site, or need information in another format, please tell us. Email <a href="mailto:{{email}}">{{email}}</a>. Describe the page and the problem and, if you can, the device and assistive technology you use. <mark>[Say how quickly you will reply, for example within 5 working days.]</mark></p>' +
                        '<h2>Formal complaints</h2><p><mark>[If a law or regulator applies to you, name the body people can contact if they are not satisfied with our reply. Otherwise delete this section.]</mark></p>',
                    ),
                  ]),
                ],
                { width: 'small' },
              ),
            ],
            { padding: 'large' },
          ),
        ],
        { review: true },
      ),
  },

  'coming-soon': {
    name: 'Coming soon',
    description: 'A single centered message with a signup button.',
    slug: 'coming-soon',
    build: () =>
      page(
        'Coming soon',
        'Something new is on the way.',
        [
          centered(
            [
              el('headline', { title: 'Something new is coming', title_element: 'h1', style: 'heading-2xlarge' }),
              T('{{company}} is getting ready to launch. Leave your email and we will let you know the moment it is live.', {
                text_size: 'lead',
              }),
              BTN(['Notify me', 'mailto:{{email}}?subject=Notify%20me', 'primary']),
            ],
            { style: 'primary', text_color: 'light', padding: 'xlarge', height: 'viewport', vertical_align: 'middle' },
          ),
        ],
        { showHeader: false, showFooter: false },
      ),
  },

  'home-projects': {
    name: 'Home: project list',
    description: 'A big statement, a short welcome, then a stack of project rows (icon, title, description) that each link to a page.',
    slug: 'index',
    build: () =>
      page('Home', 'A short welcome and the projects we are working on.', [
        SEC(
          [
            ROW([
              COL(
                [
                  el('headline', { title: 'Small tools, built carefully', title_element: 'h1', style: 'heading-2xlarge' }),
                  T('A one-sentence statement about what you make and why it matters.', { text_size: 'lead', color: 'muted' }),
                ],
                { width_medium: '2-3' },
              ),
            ]),
          ],
          { padding: 'large', remove_bottom: true },
        ),
        SEC(
          [
            ROW([
              COL(
                [
                  T(
                    'A short welcome paragraph. Say who you are, what this place is, and what a visitor will find below. Two or three sentences is plenty.',
                  ),
                ],
                { width_medium: '2-3' },
              ),
            ]),
          ],
          { padding: 'default', remove_top: true },
        ),
        SEC(
          [
            ROW([COL([H('Projects', { title_element: 'h2' })])]),
            ...[
              ['Project one', 'project-one'],
              ['Project two', 'project-two'],
              ['Project three', 'project-three'],
            ].flatMap(([n, slug], i) => [
              ...(i ? [ROW([COL([el('divider', {})])])] : []),
              ROW(
                [
                  COL([el('icon', { icon: 'album', ratio: '4', color: 'primary' })], { width_default: 'auto' }),
                  COL(
                    [
                      el('headline', {
                        title: `<a class="uk-link-reset" href="/${slug}">${n}</a>`,
                        title_element: 'h3',
                        style: 'h3',
                        margin: 'small',
                      }),
                      T('One or two sentences on what this project is and who it is for.', { color: 'muted', margin: 'small' }),
                      T(`<a href="/${slug}">Read more about ${n.toLowerCase()}</a>`),
                    ],
                    { width_default: 'expand' },
                  ),
                ],
                { column_gap: 'medium', vertical_align: 'middle' },
              ),
            ]),
          ],
          { style: 'muted', padding: 'large' },
        ),
      ]),
  },
  project: {
    name: 'Project page',
    description: 'Icon and name at the top, a goal, then free text with room for screenshots.',
    slug: 'project',
    build: () =>
      page('Project name', 'What this project is for.', [
        SEC(
          [
            ROW(
              [
                COL([el('icon', { icon: 'album', ratio: '4', color: 'primary' })], { width_default: 'auto' }),
                COL([el('headline', { title: 'Project name', title_element: 'h1', style: 'heading-large', margin: 'remove' })], {
                  width_default: 'expand',
                }),
              ],
              { column_gap: 'medium', vertical_align: 'middle' },
            ),
            ROW([
              COL(
                [T('The goal of the project in a sentence or two: what it does and who it helps.', { text_size: 'lead', color: 'muted' })],
                { width_medium: '2-3' },
              ),
            ]),
          ],
          { style: 'muted', padding: 'large' },
        ),
        SEC(
          [
            ROW(
              [
                COL([
                  H('About this project', { title_element: 'h2' }),
                  T('Describe the project here. Write as much or as little as you need. Add more text blocks, headings and lists below.'),
                  T('A second paragraph: how it started, how it works, or what is next.'),
                  P('Screenshot', 'Optional: delete this if the project does not need one', '16-9'),
                  H('How it works', { title_element: 'h2' }),
                  T('More text. Add a heading, list or image wherever it helps.'),
                  BTN(['Back to all projects', '/', 'text']),
                ]),
              ],
              { width: 'default' },
            ),
          ],
          { padding: 'large' },
        ),
      ]),
  },
  404: {
    name: '404 (page not found)',
    description: 'A friendly message with a link back home.',
    slug: '404',
    build: () =>
      page('Page not found', 'That page does not exist.', [
        centered(
          [
            el('headline', { title: '404', title_element: 'h1', style: 'heading-2xlarge', color: 'primary' }),
            H('We could not find that page', { title_element: 'h2' }),
            T('It may have moved, or the link might be wrong.'),
            BTN(['Back to home', '/', 'primary']),
          ],
          { padding: 'xlarge' },
        ),
      ]),
  },
};

Object.assign(PAGES, intranetPages({ el, H, T, P, BTN, COL, ROW, SEC, page, pageHeader, stats, cta }));

// logos (fake, as SVG)
const svg = (mark, color) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 56" role="img" aria-label="__NAME__"><title>__NAME__</title>${mark}<text x="64" y="37" font-family="-apple-system, 'Helvetica Neue', Arial, sans-serif" font-size="26" font-weight="700" fill="${color}" letter-spacing="-.3">__NAME__</text></svg>\n`;
const LOGOS = {
  beacon: svg(
    '<circle cx="28" cy="28" r="24" fill="#4f46e5"/><path d="M28 12v14l10 10" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="28" cy="28" r="3.5" fill="#fff"/>',
    '#0f172a',
  ),
  northlight: svg(
    '<rect x="6" y="6" width="44" height="44" fill="#111"/><path d="M6 50L50 6" stroke="#e4572e" stroke-width="7"/><circle cx="38" cy="38" r="6" fill="#fff"/>',
    '#111',
  ),
  labs: svg(
    '<rect x="6" y="6" width="44" height="44" rx="10" fill="#8c2f3a"/><path d="M22 15v12l-7 11a3 3 0 0 0 2.6 4.5h20.8A3 3 0 0 0 41 38l-7-11V15" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M19 15h18" stroke="#fff" stroke-width="4" stroke-linecap="round"/>',
    '#2b1a1d',
  ),
  intranet: svg(
    '<rect x="6" y="6" width="44" height="44" rx="8" fill="#1d4e89"/><path d="M16 38V22l12-8 12 8v16" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path d="M24 38V28h8v10" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>',
    '#12263f',
  ),
  greenfield: svg(
    '<path d="M28 4C46 8 54 26 44 44 36 52 18 52 10 42 4 30 12 10 28 4Z" fill="#1f7a5c"/><path d="M14 46C22 34 30 26 40 16" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>',
    '#17332b',
  ),
};

// site templates
const link = (label, href, children) => ({ label, href, ...(children ? { children } : {}) });
const SITES = {
  beacon: {
    tags: ['Product'],
    name: 'Product launch',
    description: 'A modern landing site for an app or SaaS product: hero with screenshot, features, pricing and FAQ.',
    accent: '#4f46e5',
    logo: LOGOS.beacon,
    brand: 'Beacon',
    settings: {
      title: 'Beacon',
      variables: {
        company: 'Beacon',
        tagline: 'Plans, files and people in one calm place.',
        email: 'hello@example.com',
        phone: '(555) 010-2030',
        address: '123 Market Street, Springfield',
      },
      theme: {
        '@global-primary-background': '#4f46e5',
        '@global-link-color': '#4f46e5',
        '@global-link-hover-color': '#3730a3',
        '@global-secondary-background': '#0f172a',
        '@global-muted-background': '#f5f6fb',
        '@base-heading-font-weight': '600',
        '@navbar-nav-item-text-transform': 'none',
        '@navbar-nav-item-font-size': '0.95rem',
      },
    },
    pages: [
      ['home-product', 'Home'],
      ['features', 'Features'],
      ['pricing', 'Pricing'],
      ['faq', 'FAQ'],
      ['contact', 'Contact'],
    ],
    cta: ['Start free trial', '/pricing'],
  },
  northlight: {
    tags: ['Portfolio', 'Company'],
    name: 'Studio portfolio',
    description: 'A confident, editorial site for a design studio, agency or freelancer, with a project grid.',
    accent: '#e4572e',
    logo: LOGOS.northlight,
    brand: 'Northlight',
    settings: {
      title: 'Northlight',
      variables: {
        company: 'Northlight',
        tagline: 'Brands and websites with a point of view.',
        email: 'studio@example.com',
        phone: '(555) 010-4400',
        address: '48 Mill Lane, Portland',
      },
      theme: {
        '@global-primary-background': '#c23d17',
        '@global-link-color': '#c23d17',
        '@global-link-hover-color': '#9e3012',
        '@global-secondary-background': '#111111',
        '@global-muted-background': '#f6f4f1',
        '@base-heading-font-family': "Georgia, 'Times New Roman', serif",
        '@base-heading-font-weight': '400',
        '@navbar-nav-item-text-transform': 'none',
      },
    },
    pages: [
      ['home-studio', 'Home'],
      ['work', 'Work'],
      ['about', 'About'],
      ['contact', 'Contact'],
    ],
    cta: ['Start a project', '/contact'],
  },
  labs: {
    tags: ['Portfolio', 'Showcase'],
    name: 'Project showcase',
    description: 'A lab or maker site: a big statement, a short welcome, and a stack of projects that each link to their own page.',
    accent: '#8c2f3a',
    logo: LOGOS.labs,
    brand: 'Your Lab',
    settings: {
      title: 'Your Lab',
      variables: { company: 'Your Lab', tagline: 'Small tools, built carefully.', email: 'hello@example.com', phone: '', address: '' },
      theme: {
        '@global-primary-background': '#8c2f3a',
        '@global-link-color': '#8c2f3a',
        '@global-link-hover-color': '#661f29',
        '@global-secondary-background': '#2b1a1d',
        '@global-muted-background': '#f7f3f2',
        '@base-heading-font-weight': '600',
        '@navbar-nav-item-text-transform': 'none',
      },
    },
    pages: [
      ['home-projects', 'Home'],
      ['project', 'Project one', 'project-one', true],
      ['project', 'Project two', 'project-two', true],
      ['project', 'Project three', 'project-three', true],
      ['contact', 'Contact'],
    ],
    cta: ['Get in touch', '/contact'],
  },
  intranet: {
    tags: ['Intranet'],
    name: 'Company intranet',
    description: 'An internal site for a small company: announcements, guides, policies, forms, directory, projects and office info.',
    accent: '#1d4e89',
    logo: LOGOS.intranet,
    brand: 'Your Company',
    settings: {
      title: 'Your Company intranet',
      variables: {
        company: 'Your Company',
        tagline: 'Everything you need to get your work done.',
        email: 'it@example.com',
        phone: '(555) 010-0100',
        address: '1 Main Street, Springfield',
      },
      theme: {
        '@global-primary-background': '#1d4e89',
        '@global-link-color': '#1d4e89',
        '@global-link-hover-color': '#12335c',
        '@global-secondary-background': '#12263f',
        '@global-muted-background': '#f3f6fa',
        '@base-heading-font-weight': '600',
        '@navbar-nav-item-text-transform': 'none',
        '@navbar-nav-item-font-size': '0.95rem',
      },
    },
    pages: [
      ['home-intranet', 'Home'],
      ['items-grid', 'Guides'],
      ['article', 'Guide: Connect to the VPN'],
      ['resource-library', 'Resources'],
      ['apps', 'Apps and tools'],
      ['forms', 'Forms'],
      ['policies', 'Policies'],
      ['directory', 'Directory'],
      ['department', 'Operations'],
      ['hr-hub', 'HR hub'],
      ['onboarding', 'New here'],
      ['news', 'Announcements'],
      ['calendar', 'Calendar'],
      ['projects-board', 'Projects'],
      ['meeting-notes', 'Meeting notes'],
      ['changelog', 'Change log'],
      ['office', 'Office'],
      ['it-help', 'IT help'],
      ['404', 'Page not found'],
    ],
    cta: ['IT help', '/it-help'],
    menus: () => ({
      main: [
        link('Home', '/'),
        link('Work', '/projects', [
          link('Projects', '/projects'),
          link('Apps and tools', '/apps'),
          link('Calendar', '/calendar'),
          link('Meeting notes', '/meetings'),
        ]),
        link('Resources', '/items', [
          link('Guides', '/items'),
          link('Resource library', '/resources'),
          link('Forms', '/forms'),
          link('Policies', '/policies'),
          link('Change log', '/changelog'),
        ]),
        link('People', '/directory', [
          link('Directory', '/directory'),
          link('Operations', '/department'),
          link('HR hub', '/hr'),
          link('New here', '/onboarding'),
        ]),
        link('News', '/news'),
        link('Office', '/office'),
        { ...link('IT help', '/it-help'), button: 'primary' },
      ],
      footer: [
        link('Home', '/'),
        link('Guides', '/items'),
        link('Policies', '/policies'),
        link('Directory', '/directory'),
        link('News', '/news'),
        link('Office', '/office'),
        link('IT help', '/it-help'),
      ],
    }),
  },
  greenfield: {
    tags: ['Business'],
    name: 'Small business',
    description: 'A warm, trustworthy site for a local service business: services, reasons to choose you, hours and reviews.',
    accent: '#1f7a5c',
    logo: LOGOS.greenfield,
    brand: 'Greenfield',
    settings: {
      title: 'Greenfield',
      variables: {
        company: 'Greenfield',
        tagline: 'Friendly, reliable help for your home and garden.',
        email: 'hello@example.com',
        phone: '(555) 010-7788',
        address: '9 Orchard Road, Springfield',
      },
      theme: {
        '@global-primary-background': '#1f7a5c',
        '@global-link-color': '#1f7a5c',
        '@global-link-hover-color': '#155a43',
        '@global-secondary-background': '#17332b',
        '@global-muted-background': '#f3f7f4',
        '@navbar-nav-item-text-transform': 'none',
      },
    },
    pages: [
      ['home-business', 'Home'],
      ['services', 'Services'],
      ['about', 'About'],
      ['contact', 'Contact'],
    ],
    cta: ['Book a visit', '/contact'],
  },
};

const w = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n');
};
const slugOf = (key) => PAGES[key].slug;

function header() {
  reset();
  return {
    layout: [
      SEC(
        [
          ROW(
            [
              COL([el('logo', { height: '40', link: '/' })], { width_default: 'expand' }),
              COL([el('navbar', { menu: 'main', show_logo: false, transparent: true })], { width_default: 'auto' }),
            ],
            { vertical_align: 'middle' },
          ),
        ],
        { style: '', padding: 'remove' },
      ),
    ],
  };
}
function footer() {
  reset();
  return {
    layout: [
      SEC(
        [
          ROW(
            [
              COL([el('logo', { height: '32', link: '/' }), T('{{tagline}}', { color: 'muted' })], { width_medium: '1-2' }),
              COL(
                [
                  el('headline', { title: 'Pages', title_element: 'div', style: 'h5' }),
                  el('menu', { menu: 'footer', style: 'nav-default' }),
                ],
                { width_medium: '1-4', width_small: '1-2' },
              ),
              COL(
                [
                  el('headline', { title: 'Contact', title_element: 'div', style: 'h5' }),
                  T('{{email}}<br>{{phone}}<br>{{address}}', { color: 'muted' }),
                ],
                { width_medium: '1-4', width_small: '1-2' },
              ),
            ],
            { column_gap: 'large' },
          ),
          ROW(
            [COL([T('© {{year}} {{company}}. All rights reserved.', { margin: 'remove', color: 'muted' })], { width_default: '1-1' })],
            {},
          ),
        ],
        { style: 'secondary', padding: 'large', text_color: 'light' },
      ),
    ],
  };
}

fs.rmSync(path.join(ROOT, 'sites'), { recursive: true, force: true });
fs.rmSync(path.join(ROOT, 'pages'), { recursive: true, force: true });

for (const [sid, spec] of Object.entries(SITES)) {
  const dir = path.join(ROOT, 'sites', sid);
  w(path.join(dir, 'template.json'), {
    id: sid,
    name: spec.name,
    description: spec.description,
    accent: spec.accent,
    tags: spec.tags,
    pages: spec.pages.map(([, t]) => t),
  });
  w(path.join(dir, 'settings.json'), {
    lang: 'en',
    urlStyle: 'flat',
    prettyUrls: false,
    logo: 'media/logo.svg',
    ...spec.settings,
    customLess: '',
    headCode: '',
    footCode: '',
  });
  w(
    path.join(dir, 'menus.json'),
    spec.menus
      ? spec.menus()
      : {
          main: [
            ...spec.pages.filter((p) => !p[3]).map(([k, t, sl]) => link(t, k.startsWith('home') ? '/' : `/${sl || slugOf(k)}`)),
            { ...link(spec.cta[0], spec.cta[1]), button: 'primary' },
          ],
          footer: spec.pages.filter((p) => !p[3]).map(([k, t, sl]) => link(t, k.startsWith('home') ? '/' : `/${sl || slugOf(k)}`)),
        },
  );
  w(path.join(dir, 'partials/header.json'), header());
  w(path.join(dir, 'partials/footer.json'), footer());
  w(path.join(dir, 'media/logo.svg'), spec.logo.replaceAll('__NAME__', spec.brand));
  for (const [key, title, sl] of spec.pages) {
    reset();
    const p = PAGES[key].build();
    const slug = key.startsWith('home') ? 'index' : sl || PAGES[key].slug;
    w(path.join(dir, 'pages', `${slug}.json`), { ...p, title, slug });
  }
}
// What kind of page each template is (the "Page type" chips) and which site styles use it (the "Style" chips).
const PAGE_TYPE = {
  'home-business': 'Home',
  'home-intranet': 'Home',
  'home-product': 'Home',
  'home-projects': 'Home',
  'home-studio': 'Home',
  about: 'About',
  contact: 'Contact',
  pricing: 'Pricing',
  features: 'Features',
  services: 'Services',
  work: 'Work',
  team: 'People',
  directory: 'People',
  department: 'People',
  faq: 'Help',
  'it-help': 'Help',
  onboarding: 'Help',
  'hr-hub': 'Help',
  legal: 'Legal',
  privacy: 'Legal',
  accessibility: 'Legal',
  404: 'Utility',
  'coming-soon': 'Utility',
  project: 'Projects',
  'projects-board': 'Projects',
  'meeting-notes': 'Projects',
  'items-grid': 'Grids and lists',
  'resource-library': 'Grids and lists',
  apps: 'Grids and lists',
  forms: 'Grids and lists',
  policies: 'Documents',
  article: 'Documents',
  changelog: 'Documents',
  news: 'News and dates',
  calendar: 'News and dates',
  office: 'About',
};
// Pages no site uses yet, tagged by hand.
const EXTRA_TAGS = { team: ['Company', 'Business'] };
// Utility and legal pages suit any style, so they carry no style tag and show under every Style chip.
const tagsOfPage = (key) => {
  const t = new Set(EXTRA_TAGS[key] || []);
  if (['Utility', 'Legal'].includes(PAGE_TYPE[key])) return [];
  for (const s of Object.values(SITES)) if (s.pages.some(([k]) => k === key)) for (const x of s.tags) t.add(x);
  return [...t];
};
for (const [key, def] of Object.entries(PAGES)) {
  reset();
  const p = def.build();
  w(path.join(ROOT, 'pages', `${key}.json`), {
    ...p,
    id: key,
    name: def.name,
    metaDescription: p.description,
    description: def.description,
    slug: def.slug,
    type: PAGE_TYPE[key] || 'Other',
    tags: tagsOfPage(key),
  });
}

// section library (the Sections tab in the Library)
const SECTION_DEFS = [
  [
    'Hero',
    'Centered hero',
    'A big centered headline with two buttons.',
    () =>
      centered(
        [
          el('headline', { title: 'A clear promise in one line', title_element: 'h1', style: 'heading-xlarge' }),
          T('One or two sentences that say who it is for and why it helps.', { text_size: 'lead' }),
          BTN(['Get started', '#', 'default'], ['Learn more', '#', 'text']),
        ],
        { style: 'primary', text_color: 'light', padding: 'xlarge' },
      ),
  ],
  [
    'Hero',
    'Hero with screenshot',
    'Headline and buttons on the left, a screenshot on the right.',
    () =>
      SEC(
        [
          ROW(
            [
              COL(
                [
                  el('headline', { title: 'Do more with less busywork', title_element: 'h1', style: 'heading-large' }),
                  T('A short supporting sentence that explains the product.', { text_size: 'lead' }),
                  BTN(['Start free trial', '#', 'default'], ['See how it works', '#', 'text']),
                ],
                { width_medium: '1-2', vertical_align: 'middle' },
              ),
              COL([P('Product screenshot', '', 'app')], { width_medium: '1-2' }),
            ],
            { column_gap: 'large', vertical_align: 'middle' },
          ),
        ],
        { style: 'primary', text_color: 'light', padding: 'large' },
      ),
  ],
  [
    'Hero',
    'Statement hero',
    'A large, quiet statement on a plain background.',
    () =>
      SEC(
        [
          ROW([
            COL(
              [
                el('headline', { title: 'We make things with a point of view.', title_element: 'h1', style: 'heading-2xlarge' }),
                T('A line about who you are and what you do.', { text_size: 'lead', color: 'muted' }),
                BTN(['See our work', '#', 'primary'], ['Get in touch', '#', 'text']),
              ],
              { width_medium: '2-3' },
            ),
          ]),
        ],
        { padding: 'xlarge' },
      ),
  ],
  [
    'Hero',
    'Hero with photo',
    'Dark hero with a photo placeholder beside the text.',
    () =>
      SEC(
        [
          ROW(
            [
              COL(
                [
                  el('headline', { title: 'Friendly, reliable help', title_element: 'h1', style: 'heading-large' }),
                  T('Serving the neighborhood for over 15 years.', { text_size: 'lead' }),
                  BTN(['Book a visit', '#', 'default']),
                ],
                { width_medium: '1-2', vertical_align: 'middle' },
              ),
              COL([P('Photo', '', '3-2')], { width_medium: '1-2' }),
            ],
            { column_gap: 'large', vertical_align: 'middle' },
          ),
        ],
        { style: 'secondary', text_color: 'light', padding: 'large' },
      ),
  ],
  [
    'Page header',
    'Page header',
    'A muted band with a title and one line of intro.',
    () => pageHeader('Page title', 'A short sentence introducing this page.'),
  ],
  [
    'Features',
    'Features (3 columns)',
    'Three icon features under a heading.',
    () =>
      featureGrid('Why choose us', 'A line that sets up the list.', [
        ['bolt', 'Fast', 'Short description of the benefit.'],
        ['lock', 'Secure', 'Short description of the benefit.'],
        ['heart', 'Friendly', 'Short description of the benefit.'],
      ]),
  ],
  [
    'Features',
    'Features (6 items)',
    'Six icon features in two rows.',
    () =>
      featureGrid('Everything in one place', 'Simple tools that work together.', [
        ['bolt', 'Fast', 'Short description.'],
        ['lock', 'Private', 'Short description.'],
        ['users', 'Teams', 'Short description.'],
        ['cloud-upload', 'Sync', 'Short description.'],
        ['settings', 'Flexible', 'Short description.'],
        ['world', 'Anywhere', 'Short description.'],
      ]),
  ],
  [
    'Features',
    'Features (4 columns)',
    'Four compact icon features.',
    () =>
      featureGrid(
        '',
        '',
        [
          ['check', 'Simple', 'Short description.'],
          ['star', 'Quality', 'Short description.'],
          ['clock', 'On time', 'Short description.'],
          ['happy', 'Friendly', 'Short description.'],
        ],
        { style: 'muted' },
      ),
  ],
  [
    'Content',
    'Image and text',
    'Text with a bulleted list beside an image.',
    () =>
      split(
        'A section heading',
        'A paragraph that explains the idea in a few lines.',
        ['First point', 'Second point', 'Third point'],
        P('Image', '', '4-3'),
      ),
  ],
  [
    'Content',
    'Text and image (flipped)',
    'Image on the left, text on the right.',
    () =>
      split(
        'A section heading',
        'A paragraph that explains the idea in a few lines.',
        ['First point', 'Second point', 'Third point'],
        P('Image', '', '4-3'),
        { reverse: true, style: 'muted' },
      ),
  ],
  [
    'Content',
    'How it works (3 steps)',
    'Three numbered steps.',
    () =>
      steps('How it works', [
        ['First', 'What happens first.'],
        ['Second', 'What happens next.'],
        ['Third', 'How it ends.'],
      ]),
  ],
  [
    'Content',
    'Numbers',
    'Four big figures with labels.',
    () =>
      stats([
        ['12', 'years in practice'],
        ['140+', 'projects'],
        ['9', 'awards'],
        ['98%', 'happy customers'],
      ]),
  ],
  [
    'Social proof',
    'Testimonials',
    'Three quote cards.',
    () =>
      quotes('What people say', [
        ['A short, specific quote about the result.', 'Maya Chen', 'Operations lead'],
        ['Another quote, ideally with a detail.', 'Jonas Weber', 'Founder'],
        ['A third quote to round it out.', 'Priya Nair', 'Manager'],
      ]),
  ],
  [
    'Social proof',
    'Logo strip',
    '"Trusted by" with a row of names.',
    () =>
      centered(
        [
          T('Trusted by teams at', { color: 'muted', text_align: 'center', margin: 'small' }),
          T(
            '<strong>Acme</strong> &nbsp;·&nbsp; <strong>Globex</strong> &nbsp;·&nbsp; <strong>Initech</strong> &nbsp;·&nbsp; <strong>Umbrella</strong>',
            { color: 'muted', text_align: 'center' },
          ),
        ],
        { padding: 'small' },
        'default',
      ),
  ],
  [
    'Pricing',
    'Pricing (3 plans)',
    'Three plan cards with the middle one highlighted.',
    () =>
      pricing('Simple pricing', 'Start free. Upgrade when you are ready.', [
        tier('Starter', '$0', '/ month', 'For trying things out.', ['1 project', 'Basic features'], '#', false),
        tier(
          'Pro',
          '$12',
          '/ month',
          'For individuals and small teams.',
          ['Unlimited projects', 'All features', 'Priority support'],
          '#',
          true,
        ),
        tier('Team', '$29', '/ month', 'For growing companies.', ['Everything in Pro', 'Roles and permissions'], '#', false),
      ]),
  ],
  [
    'Pricing',
    'FAQ',
    'A heading with an accordion of questions.',
    () =>
      faq('Frequently asked questions', [
        ['A common question?', 'A clear, short answer.'],
        ['Another question?', 'Another answer.'],
        ['One more?', 'And its answer.'],
      ]),
  ],
  [
    'People & work',
    'Team grid',
    'Four team members with photo placeholders.',
    () =>
      team('Meet the team', '', [
        ['Alex Morgan', 'Founder'],
        ['Sam Rivera', 'Design lead'],
        ['Jordan Lee', 'Engineering'],
        ['Taylor Kim', 'Customer care'],
      ]),
  ],
  [
    'People & work',
    'Project grid',
    'Six projects with image placeholders.',
    () =>
      projects([
        ['Project one', 'Brand identity'],
        ['Project two', 'Website'],
        ['Project three', 'Packaging'],
        ['Project four', 'Product design'],
        ['Project five', 'Campaign'],
        ['Project six', 'Website'],
      ]),
  ],
  ['Contact', 'Contact details', 'Message, email button and a details list.', () => contactBlock()],
  [
    'Contact',
    'Contact form',
    'A heading and a working form: name, email, message. Add your form service details to the Form.',
    () =>
      SEC(
        [
          ROW(
            [
              COL(
                [
                  H('Send us a message', { title_element: 'h2' }),
                  el('form', { send: 'formspree', ajax: true, honeypot: true, success_message: 'Thank you. Your message has been sent.' }, [
                    el('form_input', { label: 'Name', autocomplete: 'name', required: true }),
                    el('form_input', { label: 'Email', type: 'email', autocomplete: 'email', required: true }),
                    el('form_textarea', { label: 'Message', required: true }),
                    el('form_submit', { text: 'Send message' }),
                  ]),
                ],
                { width_default: '1-1' },
              ),
            ],
            { width: 'small' },
          ),
        ],
        { padding: 'large' },
      ),
  ],
  [
    'Contact',
    'Opening hours and map',
    'Hours on one side, address and a map on the other.',
    () =>
      SEC(
        [
          ROW(
            [
              COL(
                [
                  H('Opening hours', { title_element: 'h2' }),
                  el(
                    'description_list',
                    { style: 'divider' },
                    [
                      ['Monday to Friday', '8:00 to 17:30'],
                      ['Saturday', '9:00 to 14:00'],
                      ['Sunday', 'Closed'],
                    ].map(([a, b]) => el('description_list_item', { title: a, content: b })),
                  ),
                ],
                { width_medium: '1-2' },
              ),
              COL([H('Find us', { title_element: 'h2' }), T('{{address}}'), P('Map', '', '4-3')], { width_medium: '1-2' }),
            ],
            { column_gap: 'large' },
          ),
        ],
        { padding: 'large' },
      ),
  ],
  [
    'Call to action',
    'Call to action',
    'A colored band with a headline and a button.',
    () => cta('Ready when you are', 'A line that tells people what happens next.', [['Get started', '#', 'default']]),
  ],
  [
    'Call to action',
    'Dark call to action',
    'The same on a dark background.',
    () =>
      cta('Have a project in mind?', 'We would love to hear about it.', [['Start a conversation', '#', 'default']], { style: 'secondary' }),
  ],
  [
    'Footer',
    'Trademark notice',
    'A small line for the footer: other companies’ names belong to them. Edit the wording to suit.',
    () =>
      centered(
        [
          T(
            'All product names, logos and brands are property of their respective owners. Use of these names does not imply endorsement or affiliation.',
            { text_size: 'meta', color: 'muted' },
          ),
        ],
        { padding: 'small' },
        'large',
      ),
  ],
  [
    'Contact',
    'Contact form with captcha',
    'Name, email and message, sent by Web3Forms with a captcha to stop spam. Add your Web3Forms access key in Site settings.',
    () =>
      SEC(
        [
          ROW(
            [
              COL([
                H('Send us a message', { title_element: 'h2' }),
                el(
                  'form',
                  {
                    send: 'web3forms',
                    ajax: true,
                    honeypot: true,
                    captcha: true,
                    subject: 'New message from your website',
                    label: 'Contact form',
                    success_message: 'Thank you. Your message has been sent.',
                  },
                  [
                    el('form_input', { label: 'Name', autocomplete: 'name', required: true }),
                    el('form_input', { label: 'Email', type: 'email', autocomplete: 'email', required: true }),
                    el('form_textarea', { label: 'Message', required: true }),
                    el('form_submit', { text: 'Send message' }),
                  ],
                ),
              ]),
            ],
            { width: 'small' },
          ),
        ],
        { padding: 'large' },
      ),
  ],
];
const sections = SECTION_DEFS.map(([group, name, description, build], i) => {
  reset();
  return { id: `s${i + 1}`, group, name, description, node: build() };
});
w(path.join(ROOT, 'sections.json'), sections);
console.log('templates written:', Object.keys(SITES).length, 'sites,', Object.keys(PAGES).length, 'pages');
