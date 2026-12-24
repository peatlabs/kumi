// Intranet page templates (used by build.mjs). Every page is plain static content you edit in Kumi:
// no logins, no database. Names, dates and links are made-up examples to replace.
export function intranetPages(h) {
  const { el, H, T, P, BTN, COL, ROW, SEC, page, pageHeader, stats, cta } = h;

  // ---- small building blocks ----
  const item = (title, content, o = {}) => el('grid_item', { title, content, ...o });
  const grid = (items, o = {}) =>
    el('grid', { columns: '3', columns_small: '1', gap: 'medium', panel: 'card-default', title_element: 'h3', ...o }, items);
  const body = (kids, o = {}) => SEC([ROW([COL(kids)], { width: 'default' })], { padding: 'large', ...o });
  const wide = (kids, o = {}) => SEC([ROW([COL(kids)], { width: 'large' })], { padding: 'large', ...o });
  const cells = (rows) => rows.map((r) => r.map((t) => ({ t: 'text', text: t })));
  const table = (head, rows, o = {}) =>
    el('table_builder', {
      header_rows: 1,
      style: 'divider',
      responsive: true,
      middle: true,
      data: { rows: rows.length + 1, cols: head.length, cells: cells([head, ...rows]) },
      ...o,
    });
  const crumbs = (...items) =>
    el(
      'breadcrumb',
      {},
      items.map(([label, link], i) =>
        el('breadcrumb_item', i === 0 ? { label: 'Home', link: '/', icon: 'home', icon_only: true } : { label, link }),
      ),
    );
  const sub = (title, lead, kids = [], o = {}) =>
    SEC([ROW([COL([H(title, { title_element: 'h2' }), ...(lead ? [T(lead, { color: 'muted' })] : []), ...kids])], { width: 'large' })], {
      padding: 'large',
      ...o,
    });

  const P_ = {};

  // ---- Home ----
  P_['home-intranet'] = {
    name: 'Home: intranet',
    description: 'A welcome, "I need to…" quick links, latest announcements, upcoming dates and the everyday tools.',
    slug: 'index',
    build: () =>
      page('Home', 'Everything you need to get your work done in one place.', [
        SEC(
          [
            ROW(
              [
                COL(
                  [
                    el('headline', { title: 'Welcome to {{company}}', title_element: 'h1', style: 'heading-large' }),
                    T('{{tagline}} Find tools, policies, forms and people here, and see what is new.', { text_size: 'lead' }),
                    BTN(['Browse resources', '/resources', 'default'], ['New here? Start with onboarding', '/onboarding', 'text']),
                  ],
                  { width_medium: '2-3', vertical_align: 'middle' },
                ),
                COL(
                  [
                    el('panel', {
                      title: 'Need help?',
                      content: '<p>IT: {{email}}<br>Phone: {{phone}}</p>',
                      style: 'card-secondary',
                      link: '/it-help',
                      link_text: 'IT help and support',
                    }),
                  ],
                  { width_medium: '1-3' },
                ),
              ],
              { column_gap: 'large', vertical_align: 'middle' },
            ),
          ],
          { style: 'primary', text_color: 'light', padding: 'large' },
        ),
        sub('I need to…', '', [
          grid(
            [
              item('Request time off', 'Vacation, sick days and leave.', { link: '/forms', link_text: 'Open forms' }),
              item('Get IT help', 'Passwords, equipment and software.', { link: '/it-help', link_text: 'Get help' }),
              item('Find a colleague', 'Names, roles and contact details.', { link: '/directory', link_text: 'Open directory' }),
              item('Read a policy', 'Conduct, security, travel and more.', { link: '/policies', link_text: 'Read policies' }),
              item('Submit an expense', 'Claims and reimbursements.', { link: '/forms', link_text: 'Open forms' }),
              item('Open an app', 'Payroll, CRM, helpdesk and others.', { link: '/apps', link_text: 'All apps' }),
            ],
            { link_panel: true, panel: 'card-hover' },
          ),
        ]),
        sub(
          'Latest announcements',
          '',
          [
            grid(
              [
                item('Office closed Monday', 'The office is closed for the public holiday. Back to normal on Tuesday.', {
                  meta: 'Dec 12',
                  link: '/news',
                  link_text: 'Read more',
                }),
                item(
                  'New expense system',
                  'From January, expenses are submitted in the new tool. A short guide is on the Resources page.',
                  {
                    meta: 'Dec 8',
                    link: '/news',
                    link_text: 'Read more',
                  },
                ),
                item('Welcome, our new team members', 'Three people joined this month. Say hello when you see them.', {
                  meta: 'Dec 2',
                  link: '/news',
                  link_text: 'Read more',
                }),
              ],
              { panel: 'card-default' },
            ),
            BTN(['All announcements', '/news', 'text']),
          ],
          { style: 'muted' },
        ),
        SEC(
          [
            ROW(
              [
                COL(
                  [
                    H('Coming up', { title_element: 'h2' }),
                    table(
                      ['Date', 'What'],
                      [
                        ['Dec 18', 'Year-end all-hands, 10:00'],
                        ['Dec 22', 'Last day before the holiday break'],
                        ['Jan 6', 'Office reopens'],
                        ['Jan 14', 'Security training due'],
                      ],
                    ),
                    BTN(['Full calendar', '/calendar', 'text']),
                  ],
                  { width_medium: '1-2' },
                ),
                COL(
                  [
                    H('Popular this week', { title_element: 'h2' }),
                    el('list', { style: 'divider' }, [
                      el('list_item', { content: '<a href="/policies">Remote work policy</a>' }),
                      el('list_item', { content: '<a href="/article">How to set up the VPN</a>' }),
                      el('list_item', { content: '<a href="/forms">Time-off request form</a>' }),
                      el('list_item', { content: '<a href="/office">Office hours and locations</a>' }),
                    ]),
                  ],
                  { width_medium: '1-2' },
                ),
              ],
              { column_gap: 'large' },
            ),
          ],
          { padding: 'large' },
        ),
      ]),
  };

  // ---- Items grid (the generic tutorial-style grid) ----
  P_['items-grid'] = {
    name: 'Items grid (filterable)',
    description: 'A grid of cards with a filter bar. Use it for tutorials, guides, tools or any collection.',
    slug: 'items',
    build: () =>
      page('Guides', 'Short how-to guides for everyday tasks.', [
        pageHeader('Guides', 'Short how-to guides for everyday tasks. Pick a topic to narrow the list.'),
        wide([
          grid(
            [
              item('Set up your laptop', 'Install the standard apps and sign in for the first time.', {
                meta: '10 min · Getting started',
                tags: 'Getting started',
                link: '/article',
                link_text: 'Open guide',
              }),
              item('Connect to the VPN', 'Work safely from home or while travelling.', {
                meta: '5 min · IT',
                tags: 'IT',
                link: '/article',
                link_text: 'Open guide',
              }),
              item('Book a meeting room', 'Reserve a room and add the video link.', {
                meta: '3 min · Office',
                tags: 'Office',
                link: '/article',
                link_text: 'Open guide',
              }),
              item('Submit an expense', 'Take a photo, pick a category, send for approval.', {
                meta: '6 min · Finance',
                tags: 'Finance',
                link: '/article',
                link_text: 'Open guide',
              }),
              item('Reset your password', 'Change it yourself in two minutes.', {
                meta: '2 min · IT',
                tags: 'IT, Getting started',
                link: '/article',
                link_text: 'Open guide',
              }),
              item('Request time off', 'See your balance and send a request to your manager.', {
                meta: '4 min · HR',
                tags: 'HR',
                link: '/article',
                link_text: 'Open guide',
              }),
            ],
            {
              filter: true,
              filter_all_label: 'All guides',
              filter_style: 'subnav-pill',
              filter_margin: 'medium',
              title_element: 'h2',
              columns: '3',
            },
          ),
        ]),
      ]),
  };

  // ---- Resource library ----
  P_['resource-library'] = {
    name: 'Resource library',
    description: 'Documents and downloads grouped by topic, with file type and last-updated date.',
    slug: 'resources',
    build: () =>
      page('Resources', 'Documents, templates and downloads.', [
        pageHeader('Resources', 'Templates, brand files and reference documents. Download what you need.'),
        sub('Brand and templates', '', [
          table(
            ['Document', 'Type', 'Updated', ''],
            [
              ['Logo pack', 'ZIP', 'Nov 2026', '<a href="media/logo-pack.zip" download>Download</a>'],
              ['Slide template', 'PPTX', 'Oct 2026', '<a href="media/slide-template.pptx" download>Download</a>'],
              ['Letterhead', 'DOCX', 'Aug 2026', '<a href="media/letterhead.docx" download>Download</a>'],
              ['Email signature guide', 'PDF', 'Jul 2026', '<a href="media/signature-guide.pdf" download>Download</a>'],
            ],
          ),
        ]),
        sub(
          'Finance and HR',
          '',
          [
            table(
              ['Document', 'Type', 'Updated', ''],
              [
                ['Expense policy summary', 'PDF', 'Dec 2026', '<a href="media/expense-summary.pdf" download>Download</a>'],
                ['Org chart', 'PDF', 'Dec 2026', '<a href="media/org-chart.pdf" download>Download</a>'],
                ['Benefits guide', 'PDF', 'Nov 2026', '<a href="media/benefits.pdf" download>Download</a>'],
                ['Holiday calendar', 'PDF', 'Jan 2026', '<a href="media/holidays.pdf" download>Download</a>'],
              ],
            ),
          ],
          { style: 'muted' },
        ),
        sub('Can’t find it?', 'Ask the team that owns the document, or write to {{email}}.', [
          BTN(['Contact the helpdesk', '/it-help', 'default']),
        ]),
      ]),
  };

  // ---- Apps and tools directory ----
  P_['apps'] = {
    name: 'Apps and tools',
    description: 'Tiles that link to the systems staff use every day.',
    slug: 'apps',
    build: () =>
      page('Apps and tools', 'The systems we use every day.', [
        pageHeader('Apps and tools', 'Sign in to the systems you use every day.'),
        wide([
          grid(
            [
              item('Payroll', 'Payslips and tax documents.', {
                meta: 'HR',
                tags: 'People',
                link: 'https://example.com',
                link_text: 'Open',
              }),
              item('Helpdesk', 'Report a problem or request equipment.', {
                meta: 'IT',
                tags: 'IT',
                link: 'https://example.com',
                link_text: 'Open',
              }),
              item('CRM', 'Customers, deals and notes.', { meta: 'Sales', tags: 'Work', link: 'https://example.com', link_text: 'Open' }),
              item('Expenses', 'Claims and receipts.', {
                meta: 'Finance',
                tags: 'Finance',
                link: 'https://example.com',
                link_text: 'Open',
              }),
              item('Calendar and email', 'Your mail, meetings and rooms.', {
                meta: 'Everyone',
                tags: 'Work',
                link: 'https://example.com',
                link_text: 'Open',
              }),
              item('Learning portal', 'Training courses and certificates.', {
                meta: 'People',
                tags: 'People',
                link: 'https://example.com',
                link_text: 'Open',
              }),
              item('File storage', 'Shared drives and documents.', {
                meta: 'Everyone',
                tags: 'Work',
                link: 'https://example.com',
                link_text: 'Open',
              }),
              item('Time tracking', 'Log hours against projects.', {
                meta: 'Everyone',
                tags: 'Work, Finance',
                link: 'https://example.com',
                link_text: 'Open',
              }),
            ],
            {
              columns: '4',
              filter: true,
              filter_all_label: 'All apps',
              filter_style: 'subnav-pill',
              filter_margin: 'medium',
              title_element: 'h2',
              link_style: 'button',
            },
          ),
        ]),
      ]),
  };

  // ---- Staff directory ----
  P_['directory'] = {
    name: 'Staff directory',
    description: 'People cards with role, department and contact details, filterable by department.',
    slug: 'directory',
    build: () => {
      const person = (name, role, dept, email) =>
        item(name, `${role}<br><a href="mailto:${email}">${email}</a>`, { meta: dept, tags: dept });
      return page('Staff directory', 'Who is who, and how to reach them.', [
        pageHeader('Staff directory', 'Find a colleague by department. Names and details here are examples to replace.'),
        wide([
          grid(
            [
              person('Alex Morgan', 'Chief Executive', 'Leadership', 'alex@example.com'),
              person('Priya Shah', 'Head of Operations', 'Operations', 'priya@example.com'),
              person('Sam Ortiz', 'Finance Manager', 'Finance', 'sam@example.com'),
              person('Jordan Lee', 'HR Partner', 'People', 'jordan@example.com'),
              person('Taylor Brooks', 'IT Lead', 'IT', 'taylor@example.com'),
              person('Casey Nguyen', 'Sales Lead', 'Sales', 'casey@example.com'),
              person('Riley Evans', 'Office Manager', 'Operations', 'riley@example.com'),
              person('Morgan Diaz', 'Accountant', 'Finance', 'morgan@example.com'),
            ],
            {
              columns: '4',
              filter: true,
              filter_all_label: 'Everyone',
              filter_style: 'subnav-pill',
              filter_margin: 'medium',
              title_element: 'h2',
            },
          ),
        ]),
      ]);
    },
  };

  // ---- Department page ----
  P_['department'] = {
    name: 'Department page',
    description: 'One department: what it does, who is in it, key links and news.',
    slug: 'department',
    build: () =>
      page('Operations', 'What the Operations team does and how to reach it.', [
        SEC(
          [
            ROW(
              [
                COL([
                  crumbs(['Home'], ['Directory', '/directory'], ['Operations']),
                  H('Operations', { title_element: 'h1', style: 'heading-large' }),
                  T('We keep the office, suppliers and day-to-day processes running smoothly.', { text_size: 'lead', color: 'muted' }),
                ]),
              ],
              { width: 'large' },
            ),
          ],
          { style: 'muted', padding: 'large' },
        ),
        SEC(
          [
            ROW(
              [
                COL(
                  [
                    H('What we do', { title_element: 'h2' }),
                    el('list', { style: 'bullet' }, [
                      el('list_item', { content: 'Office, facilities and equipment' }),
                      el('list_item', { content: 'Suppliers, contracts and purchasing' }),
                      el('list_item', { content: 'Health and safety' }),
                      el('list_item', { content: 'Travel and events' }),
                    ]),
                    H('Latest from the team', { title_element: 'h2' }),
                    T('<strong>Dec 10</strong> · New visitor sign-in process starts in January.'),
                    T('<strong>Nov 28</strong> · Parking permits renew at the end of the month.'),
                  ],
                  { width_medium: '2-3' },
                ),
                COL(
                  [
                    el('panel', {
                      title: 'Contact',
                      content: '<p>Priya Shah, Head of Operations<br>ops@example.com<br>Ext. 204</p>',
                      style: 'card-default',
                    }),
                    el('panel', {
                      title: 'Quick links',
                      content:
                        '<ul class="uk-list"><li><a href="/forms">Request forms</a></li><li><a href="/policies">Policies</a></li><li><a href="/office">Office info</a></li></ul>',
                      style: 'card-default',
                    }),
                  ],
                  { width_medium: '1-3' },
                ),
              ],
              { column_gap: 'large' },
            ),
          ],
          { padding: 'large' },
        ),
        sub(
          'The team',
          '',
          [
            grid(
              [
                item('Priya Shah', 'Head of Operations'),
                item('Riley Evans', 'Office Manager'),
                item('Devon Park', 'Facilities Coordinator'),
                item('Jamie Cole', 'Purchasing Assistant'),
              ],
              { columns: '4' },
            ),
          ],
          { style: 'muted' },
        ),
      ]),
  };

  // ---- Policies ----
  P_['policies'] = {
    name: 'Policies and procedures',
    description: 'Policies grouped by topic in an accordion, each with its owner and last review date.',
    slug: 'policies',
    build: () => {
      const pol = (title, owner, date, text) =>
        el('accordion_item', { title, content: `<p>${text}</p><p class="uk-text-meta">Owner: ${owner} · Last reviewed ${date}</p>` });
      const group = (title, items) => [
        H(title, { title_element: 'h2' }),
        el('accordion', { collapsible: true, open_first: false, deeplinks: true }, items),
      ];
      return page('Policies and procedures', 'The rules and the reasons behind them.', [
        pageHeader('Policies and procedures', 'Short summaries of our policies. Each one lists who owns it and when it was last reviewed.'),
        body([
          ...group('Working here', [
            pol(
              'Code of conduct',
              'HR',
              'Sep 2026',
              'How we treat each other, our clients and our suppliers. Replace this with a short summary and a link to the full document.',
            ),
            pol('Remote and hybrid work', 'HR', 'Oct 2026', 'Who can work from home, how many days, and what to agree with your manager.'),
            pol('Holidays and time off', 'HR', 'Jan 2026', 'How much leave you have, how to request it, and public holidays.'),
          ]),
          ...group('Security and IT', [
            pol('Acceptable use', 'IT', 'Aug 2026', 'What you may and may not do with company equipment and accounts.'),
            pol('Passwords and sign-in', 'IT', 'Nov 2026', 'Length, two-step sign-in and how to report a lost device.'),
            pol('Data protection', 'Legal', 'Jun 2026', 'How personal data is handled, kept and deleted.'),
          ]),
          ...group('Money and travel', [
            pol('Expenses', 'Finance', 'Dec 2026', 'What you can claim, receipts, and how long approval takes.'),
            pol('Business travel', 'Operations', 'Mar 2026', 'Booking, limits and who approves a trip.'),
          ]),
          T('Need a policy that is not listed? Write to {{email}}.', { color: 'muted' }),
        ]),
      ]);
    },
  };

  // ---- Forms ----
  P_['forms'] = {
    name: 'Forms center',
    description: 'Request forms with who handles each one and how long it takes.',
    slug: 'forms',
    build: () =>
      page('Forms', 'Request forms and who handles them.', [
        pageHeader('Forms', 'Pick the form you need. Each row says who handles it and how long it usually takes.'),
        wide([
          table(
            ['Form', 'Goes to', 'Usual time', ''],
            [
              ['Time-off request', 'Your manager', '1 day', '<a href="media/time-off.pdf" download>Download form</a>'],
              ['Expense claim', 'Finance', '5 days', '<a href="media/expense.pdf" download>Download form</a>'],
              ['New equipment', 'IT', '3 days', '<a href="/it-help">Ask IT</a>'],
              ['Travel request', 'Operations', '2 days', '<a href="media/travel.pdf" download>Download form</a>'],
              ['Change of details', 'HR', '2 days', '<a href="media/details.pdf" download>Download form</a>'],
              ['Building access', 'Operations', '1 day', '<a href="media/access.pdf" download>Download form</a>'],
            ],
          ),
          H('Not sure which form?', { title_element: 'h2' }),
          T('Ask the helpdesk and we will point you to the right one.'),
          BTN(['Contact the helpdesk', '/it-help', 'default']),
        ]),
      ]),
  };

  // ---- Onboarding ----
  P_['onboarding'] = {
    name: 'Onboarding checklist',
    description: 'A week-by-week checklist for new starters, with links to what they need.',
    slug: 'onboarding',
    build: () => {
      const week = (title, items) => [
        H(title, { title_element: 'h2' }),
        el(
          'list',
          { style: 'divider' },
          items.map((c) => el('list_item', { content: c })),
        ),
      ];
      return page('New here', 'A checklist for your first weeks.', [
        pageHeader(
          'Welcome to {{company}}',
          'A checklist for your first weeks. Check things off as you go and ask your manager if anything is unclear.',
        ),
        body([
          ...week('Before day one', [
            'Return your signed contract and bank details to HR',
            'Check your laptop and accounts are ready (IT will email you)',
            'Read the <a href="/policies">code of conduct</a>',
          ]),
          ...week('Week one', [
            'Meet your manager and your team',
            'Sign in to the <a href="/apps">main apps</a>',
            'Set up two-step sign-in and the <a href="/article">VPN</a>',
            'Find your way around the <a href="/office">office</a>',
            'Look at the <a href="/directory">staff directory</a> and say hello',
          ]),
          ...week('First month', [
            'Complete the security training',
            'Agree your goals with your manager',
            'Read the policies for your department',
            'Book a catch-up with HR',
          ]),
          el('progress', { label: 'Example: your onboarding progress', value: '40', max: '100', show_value: true }),
          T('That bar is an example. Change its value as you add real tracking, or delete it.', { color: 'muted', text_size: 'small' }),
        ]),
        cta('Questions on your first day?', 'Everyone was new once. Ask away.', [['Contact HR', '/it-help', 'default']]),
      ]);
    },
  };

  // ---- IT help ----
  P_['it-help'] = {
    name: 'IT help and support',
    description: 'Common fixes, how to get help, and a notice area for outages.',
    slug: 'it-help',
    build: () =>
      page('IT help', 'Fix common problems or get in touch.', [
        pageHeader('IT help and support', 'Try the quick fixes first. If that does not work, contact us.'),
        SEC(
          [
            ROW(
              [
                COL(
                  [
                    el('panel', {
                      title: 'Service status',
                      content:
                        '<p>All systems are running normally.</p><p class="uk-text-meta">Update this message when something is down.</p>',
                      style: 'card-primary',
                    }),
                  ],
                  { width_medium: '1-3' },
                ),
                COL(
                  [
                    el('panel', {
                      title: 'Contact IT',
                      content: '<p>Email {{email}}<br>Phone {{phone}}<br>Mon to Fri, 8:00 to 18:00</p>',
                      style: 'card-default',
                    }),
                  ],
                  { width_medium: '1-3' },
                ),
                COL(
                  [
                    el('panel', {
                      title: 'Urgent',
                      content: '<p>Lost laptop or a suspected security problem? Call straight away.</p>',
                      style: 'card-secondary',
                    }),
                  ],
                  { width_medium: '1-3' },
                ),
              ],
              { column_gap: 'medium', match: true },
            ),
          ],
          { padding: 'large' },
        ),
        SEC(
          [
            ROW(
              [
                COL(
                  [
                    H('Quick fixes', { title_element: 'h2' }),
                    el('accordion', { collapsible: true, open_first: true }, [
                      el('accordion_item', {
                        title: 'I forgot my password',
                        content: '<p>Use “Forgot password” on the sign-in page. A link arrives by email within a few minutes.</p>',
                      }),
                      el('accordion_item', {
                        title: 'My computer is slow',
                        content: '<p>Restart it, close unused programs, and check for updates. Still slow? Contact IT.</p>',
                      }),
                      el('accordion_item', {
                        title: 'I cannot connect to the VPN',
                        content: '<p>Check your internet first, then sign out and in again. See the <a href="/article">VPN guide</a>.</p>',
                      }),
                      el('accordion_item', {
                        title: 'I need new equipment',
                        content: '<p>Use the New equipment form on the <a href="/forms">Forms</a> page.</p>',
                      }),
                    ]),
                  ],
                  { width: 'default' },
                ),
              ],
              { width: 'small' },
            ),
          ],
          { style: 'muted', padding: 'large' },
        ),
      ]),
  };

  // ---- Announcements ----
  P_['news'] = {
    name: 'Announcements',
    description: 'A pinned notice and a list of dated announcements.',
    slug: 'news',
    build: () => {
      const post = (date, title, text) => [
        T(date, { color: 'muted', text_size: 'small', margin: 'remove' }),
        el('headline', { title, title_element: 'h2', style: 'h4', margin: 'small' }),
        T(text),
        el('divider', {}),
      ];
      return page('Announcements', 'What is new at {{company}}.', [
        pageHeader('Announcements', 'What is new at {{company}}.'),
        body([
          el('panel', {
            title: 'Pinned: office closed on Monday',
            content: '<p>The office is closed for the public holiday. Normal opening resumes on Tuesday at 8:30.</p>',
            style: 'card-primary',
          }),
          ...post(
            'Dec 8, 2026',
            'New expense system from January',
            'Expenses move to the new tool on January 1. A short guide is on the Resources page and a drop-in session is planned for the first week.',
          ),
          ...post(
            'Dec 2, 2026',
            'Welcome, our newest team members',
            'Three people joined this month in Sales, Finance and IT. Say hello when you see them.',
          ),
          ...post(
            'Nov 20, 2026',
            'Security training due January 14',
            'Everyone needs to complete the yearly security training. It takes about 20 minutes.',
          ),
          ...post('Nov 4, 2026', 'Car park changes', 'Visitor spaces move to the north side while the south side is resurfaced.'),
          T('Older posts can be moved to a separate page, such as “Archive”.', { color: 'muted', text_size: 'small' }),
        ]),
      ]);
    },
  };

  // ---- Calendar ----
  P_['calendar'] = {
    name: 'Company calendar',
    description: 'Dates and events as a simple list, with holidays highlighted.',
    slug: 'calendar',
    build: () =>
      page('Calendar', 'Key dates, events and holidays.', [
        pageHeader('Company calendar', 'Key dates, events and holidays. Update this list as the year goes on.'),
        wide([
          table(
            ['Date', 'Event', 'Where', 'Type'],
            [
              ['Dec 18', 'Year-end all-hands', 'Main hall and online', 'Company'],
              ['Dec 22', 'Last working day of the year', '', 'Holiday'],
              ['Jan 6', 'Office reopens', '', 'Holiday'],
              ['Jan 14', 'Security training due', 'Online', 'Deadline'],
              ['Feb 3', 'Quarterly planning', 'Room 2', 'Company'],
              ['Feb 20', 'Team lunch', 'Canteen', 'Social'],
            ],
          ),
          T('Looking for something live? Link to your shared calendar here with a button.', { color: 'muted' }),
          BTN(['Open the shared calendar', 'https://example.com', 'default']),
        ]),
      ]),
  };

  // ---- Project status board ----
  P_['projects-board'] = {
    name: 'Project status board',
    description: 'Project cards with a status, an owner and a due date, filterable by status. Edited by hand in Kumi.',
    slug: 'projects',
    build: () => {
      const proj = (title, status, owner, due, text) =>
        item(title, `${text}<br><span class="uk-text-meta">Owner: ${owner} · Due ${due}</span>`, { meta: status, tags: status });
      return page('Projects', 'What is in progress, at risk and done.', [
        pageHeader('Project status', 'A snapshot of what we are working on. Updated weekly.'),
        stats([
          ['4', 'On track'],
          ['2', 'At risk'],
          ['1', 'Blocked'],
          ['3', 'Done'],
        ]),
        wide([
          grid(
            [
              proj('New website', 'On track', 'Jordan', 'Feb 15', 'Design is approved and content is being written.'),
              proj('Office move', 'At risk', 'Riley', 'Mar 1', 'Builder is two weeks behind. Dates under review.'),
              proj('Expense tool rollout', 'On track', 'Sam', 'Jan 1', 'Training sessions are booked.'),
              proj('Security audit', 'Blocked', 'Taylor', 'Jan 31', 'Waiting on the supplier’s report.'),
              proj('Customer portal', 'At risk', 'Casey', 'Apr 10', 'Scope grew. A plan is due this week.'),
              proj('Annual report', 'Done', 'Alex', 'Nov 30', 'Published and sent to the board.'),
            ],
            {
              filter: true,
              filter_all_label: 'All projects',
              filter_style: 'subnav-pill',
              filter_margin: 'medium',
              title_element: 'h2',
              columns: '3',
            },
          ),
        ]),
        sub(
          'Progress',
          '',
          [
            el('progress', { label: 'New website', value: '65', max: '100', show_value: true }),
            el('progress', { label: 'Expense tool rollout', value: '85', max: '100', show_value: true }),
            el('progress', { label: 'Office move', value: '30', max: '100', show_value: true }),
            el('progress', { label: 'Customer portal', value: '20', max: '100', show_value: true }),
          ],
          { style: 'muted' },
        ),
      ]);
    },
  };

  // ---- Meeting notes index ----
  P_['meeting-notes'] = {
    name: 'Meeting notes index',
    description: 'A dated list of meetings, each linking to its notes.',
    slug: 'meetings',
    build: () =>
      page('Meeting notes', 'Notes from past meetings.', [
        pageHeader('Meeting notes', 'Agendas and notes from team meetings.'),
        wide([
          table(
            ['Date', 'Meeting', 'Notes'],
            [
              ['Dec 15', 'Leadership weekly', '<a href="/article">Open notes</a>'],
              ['Dec 11', 'Project review', '<a href="/article">Open notes</a>'],
              ['Dec 8', 'All-hands', '<a href="/article">Open notes</a>'],
              ['Dec 1', 'Leadership weekly', '<a href="/article">Open notes</a>'],
              ['Nov 24', 'Project review', '<a href="/article">Open notes</a>'],
            ],
          ),
        ]),
      ]),
  };

  // ---- Knowledge base article ----
  P_['article'] = {
    name: 'Knowledge base article',
    description: 'A how-to article with numbered steps, a tip, and related guides.',
    slug: 'article',
    build: () =>
      page('How to connect to the VPN', 'Step by step.', [
        SEC(
          [
            ROW(
              [
                COL([
                  crumbs(['Home'], ['Guides', '/items'], ['Connect to the VPN']),
                  H('How to connect to the VPN', { title_element: 'h1', style: 'heading-large' }),
                  T('Work safely from home or while travelling. Takes about five minutes.', { text_size: 'lead', color: 'muted' }),
                  T('Updated Dec 2026 · IT', { color: 'muted', text_size: 'small' }),
                ]),
              ],
              { width: 'default' },
            ),
          ],
          { style: 'muted', padding: 'large' },
        ),
        body([
          H('Before you start', { title_element: 'h2' }),
          T('You need your work laptop and a working internet connection.'),
          H('Steps', { title_element: 'h2' }),
          el('list', { style: 'decimal' }, [
            el('list_item', { content: 'Open the VPN app from the Start menu or Applications folder.' }),
            el('list_item', { content: 'Choose <strong>{{company}}</strong> from the list.' }),
            el('list_item', { content: 'Sign in with your work email and approve the prompt on your phone.' }),
            el('list_item', { content: 'Wait for the green “Connected” message.' }),
          ]),
          P('Screenshot', 'Optional: show the VPN app window', '16-9'),
          el('panel', {
            title: 'Tip',
            content: '<p>If it will not connect, restart the app and try again before contacting IT.</p>',
            style: 'card-secondary',
          }),
          H('Related guides', { title_element: 'h2' }),
          el('list', { style: 'bullet' }, [
            el('list_item', { content: '<a href="/article">Set up two-step sign-in</a>' }),
            el('list_item', { content: '<a href="/article">Reset your password</a>' }),
            el('list_item', { content: '<a href="/it-help">Contact IT</a>' }),
          ]),
          BTN(['Back to all guides', '/items', 'text']),
        ]),
      ]),
  };

  // ---- Change log ----
  P_['changelog'] = {
    name: 'Change log',
    description: 'What changed and when, for an internal tool or process.',
    slug: 'changelog',
    build: () => {
      const rel = (v, date, items) => [
        el('headline', { title: `${v} · ${date}`, title_element: 'h2', style: 'h4' }),
        el(
          'list',
          { style: 'bullet' },
          items.map((c) => el('list_item', { content: c })),
        ),
      ];
      return page('Change log', 'What changed and when.', [
        pageHeader('Change log', 'A running list of what changed.'),
        body([
          ...rel('Version 1.2', 'Dec 2026', ['New expense categories', 'Faster approval emails', 'Fixed duplicate receipts']),
          ...rel('Version 1.1', 'Oct 2026', ['Added mobile photo upload', 'Approvers can add comments']),
          ...rel('Version 1.0', 'Aug 2026', ['First release']),
        ]),
      ]);
    },
  };

  // ---- Office info ----
  P_['office'] = {
    name: 'Office information',
    description: 'Locations, opening hours, getting here and emergency contacts.',
    slug: 'office',
    build: () =>
      page('Office information', 'Where we are and how to get around.', [
        pageHeader('Office information', 'Where we are, when we are open and who to call.'),
        SEC(
          [
            ROW(
              [
                COL(
                  [
                    H('Main office', { title_element: 'h2' }),
                    el('description_list', { style: 'divider' }, [
                      el('description_list_item', { title: 'Address', content: '{{address}}' }),
                      el('description_list_item', { title: 'Hours', content: 'Mon to Fri, 8:30 to 17:30' }),
                      el('description_list_item', { title: 'Reception', content: '{{phone}}' }),
                      el('description_list_item', {
                        title: 'Parking',
                        content: 'Visitor spaces by the north entrance. Staff permits at reception.',
                      }),
                    ]),
                  ],
                  { width_medium: '1-2' },
                ),
                COL([P('Map or floor plan', '', '4-3')], { width_medium: '1-2' }),
              ],
              { column_gap: 'large' },
            ),
          ],
          { padding: 'large' },
        ),
        sub(
          'Emergency contacts',
          '',
          [
            table(
              ['Who', 'Phone', 'When'],
              [
                ['Emergency services', '911', 'Any danger to people'],
                ['Building security', 'Ext. 100', 'Alarms, locked doors'],
                ['First aiders', 'Ext. 101', 'Illness or injury'],
                ['Facilities', 'Ext. 204', 'Heat, light, leaks'],
              ],
            ),
          ],
          { style: 'muted' },
        ),
        sub('Meeting rooms', '', [
          grid(
            [
              item('Room 1', 'Seats 6, video call equipment.'),
              item('Room 2', 'Seats 12, projector and whiteboard.'),
              item('The hall', 'Seats 60, for all-hands and events.'),
            ],
            { columns: '3' },
          ),
        ]),
      ]),
  };

  // ---- HR hub ----
  P_['hr-hub'] = {
    name: 'Benefits and HR hub',
    description: 'Benefits, pay dates, time off and who to contact in HR.',
    slug: 'hr',
    build: () =>
      page('HR hub', 'Pay, benefits and time off.', [
        pageHeader('HR hub', 'Pay, benefits, time off and people support.'),
        wide([
          grid(
            [
              item('Pay and payslips', 'Pay dates, payslips and tax documents.', { link: '/apps', link_text: 'Open payroll' }),
              item('Benefits', 'Health, pension and perks.', { link: '/resources', link_text: 'Read the guide' }),
              item('Time off', 'Your balance, how to request, public holidays.', { link: '/forms', link_text: 'Request time off' }),
              item('Learning', 'Courses and development budget.', { link: '/apps', link_text: 'Open the portal' }),
              item('Wellbeing', 'Support, counselling and flexible working.', { link: '/policies', link_text: 'Read more' }),
              item('Leaving us', 'Notice, handover and final pay.', { link: '/policies', link_text: 'Read more' }),
            ],
            { columns: '3', title_element: 'h2' },
          ),
        ]),
        sub(
          'Pay dates',
          '',
          [
            table(
              ['Month', 'Pay date'],
              [
                ['December', 'Dec 19 (early, for the holidays)'],
                ['January', 'Jan 28'],
                ['February', 'Feb 26'],
              ],
            ),
          ],
          { style: 'muted' },
        ),
      ]),
  };

  return P_;
}
