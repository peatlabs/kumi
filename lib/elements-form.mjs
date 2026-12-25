// Form element and the fields that only make sense inside it. Merged into the registry by elements.mjs.
// A static site has no server of its own, so a Form sends to a form service, an address of your own, or the visitor's email app.
import { cx, esc, tag } from './h.mjs';
import { sel, txt, area, chk, num, link, COMMON_FIELDS, COMMON_DEFAULTS, root, btnClass } from './fields.mjs';

const GROUP = 'form';
const FIELD_TAB = { tab: 'content' };

const slug = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
const nameOf = (p) => (p.name && /^[\w.-]+$/.test(p.name) ? p.name : slug(p.label) || 'field');
const optionsOf = (text) =>
  String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [label, value] = l.split('|').map((x) => x.trim());
      return { label, value: value ?? label };
    });
// "I agree to the [privacy policy](/privacy)": only links, everything else is text
const inline = (s) =>
  esc(s).replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*|#[^)\s]*)\)/g, (_, t, u) => `<a href="${u.replace(/"/g, '%22')}">${t}</a>`);

const plainLabel = (s) => String(s || '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
const requiredMark = '<span class="uk-text-danger" aria-hidden="true"> *</span>';

// Label, control and help text of one field.
function wrap(p, ctx, node, control, { legend = false, extra = {} } = {}) {
  const id = `f-${node.id}`;
  if (!ctx.formDepth) ctx.warnings.push(`${p.label || 'A form field'}: fields only work inside a Form element`);
  if (!String(p.label || '').trim()) ctx.warnings.push('A form field has no label, so screen readers cannot name it');
  const lab = `${esc(p.label || '')}${p.required ? requiredMark : ''}`;
  const labelHtml = legend
    ? tag('legend', { class: cx('uk-form-label', p.label_hidden && 'uk-hidden-visually') }, lab)
    : tag('label', { class: cx('uk-form-label', p.label_hidden && 'uk-hidden-visually'), for: id }, lab);
  const help = p.help ? tag('div', { class: 'uk-text-meta uk-margin-small-top', id: `${id}-h` }, esc(p.help)) : '';
  const inner = `${labelHtml}${legend ? control : tag('div', { class: 'uk-form-controls' }, control)}${help}`;
  return root(
    p,
    legend ? 'fieldset' : 'div',
    cx(legend ? 'uk-fieldset' : '', 'tm-form-field'),
    { 'data-kumi-field': true, ...(legend ? { 'data-kumi-group': true } : {}), ...extra },
    inner,
  );
}
const ariaHelp = (p, node) => (p.help ? `f-${node.id}-h` : undefined);
const sizeClass = (p, base) => cx(base, p.size && `uk-form-${p.size}`);

const SIZES = [
  ['Default', ''],
  ['Small', 'small'],
  ['Large', 'large'],
];
const common = (labelText = 'Label') => ({
  label: txt(labelText, FIELD_TAB),
  label_hidden: chk('Hide the label visually (screen readers still read it)', { tab: 'settings' }),
  name: txt('Field name', {
    tab: 'settings',
    hint: 'The key the answer is sent under. Leave empty to use the label. Letters, numbers, dot, dash and underscore.',
  }),
  help: txt('Help text', FIELD_TAB),
  required: chk('Required', FIELD_TAB),
});

export const FORM_ELEMENTS = {
  form: {
    title: 'Form',
    group: 'basic',
    accepts: ['*', 'row'],
    placeholder: [
      ['form_input', { label: 'Name', autocomplete: 'name', required: true }],
      ['form_input', { label: 'Email', type: 'email', autocomplete: 'email', required: true }],
      ['form_textarea', { label: 'Message', required: true }],
      ['form_submit', { text: 'Send message' }],
    ],
    defaults: {
      send: 'formspree',
      ajax: true,
      honeypot: true,
      success_message: 'Thank you. Your message has been sent.',
      ...COMMON_DEFAULTS,
    },
    fields: {
      send: sel(
        'Send the answers to',
        [
          ['Formspree (form service)', 'formspree'],
          ['Web3Forms (form service)', 'web3forms'],
          ['An address of my own', 'custom'],
          ['The visitor’s email app (least reliable)', 'mailto'],
        ],
        {
          tab: 'content',
          hint: 'A static site has no server, so something else has to receive the answers. A form service emails them to you.',
        },
      ),
      formspree_id: txt('Formspree form ID', {
        tab: 'content',
        placeholder: 'xyzabcde',
        showIf: { send: 'formspree' },
        hint: 'From your form’s page on formspree.io: the last part of its address.',
      }),
      web3forms_key: txt('Web3Forms access key', {
        tab: 'content',
        showIf: { send: 'web3forms' },
        hint: 'Leave empty to use the key from Site settings. Fill it in only if this form should send to a different email address.',
      }),
      captcha: chk('Ask visitors to pass a captcha (hCaptcha)', {
        tab: 'content',
        showIf: { send: 'web3forms' },
        hint: 'Also choose hCaptcha as the spam protection in your Web3Forms form settings. It works on the published site, not in this preview.',
      }),
      endpoint: txt('Address that receives the form (https)', {
        tab: 'content',
        placeholder: 'https://example.com/send',
        showIf: { send: 'custom' },
        hint: 'Your own form handler, a serverless function or Apps Script. It receives a normal form post.',
      }),
      mailto_to: txt('Send to this email address', { tab: 'content', showIf: { send: 'mailto' } }),
      subject: txt('Email subject', { tab: 'content' }),
      ajax: chk('Send without leaving the page', {
        tab: 'settings',
        showIf: { send: ['formspree', 'web3forms', 'custom'] },
        hint: 'Shows the thank-you message in place. A custom address must allow requests from your site (CORS), or turn this off.',
      }),
      success_message: txt('Thank-you message', { tab: 'settings' }),
      error_message: txt('Error message', { tab: 'settings', placeholder: 'Something went wrong. Please try again.' }),
      redirect: link('Go to this page after sending (optional)', {
        tab: 'settings',
        placeholder: '/thanks',
        showIf: { ajax: '*' },
        hint: 'A page of your site, shown instead of the message. Pick one from the list: pages whose type is Thank-you come first, and are kept out of search results.',
      }),
      honeypot: chk('Hide a trap field to catch spam bots', { tab: 'settings', showIf: { send: ['formspree', 'web3forms', 'custom'] } }),
      min_time: chk('Reject answers sent within 3 seconds of loading the page', {
        tab: 'settings',
        hint: 'Bots fill forms instantly. A person who is too quick just sees a message and tries again.',
      }),
      question: txt('Spam question (optional)', {
        tab: 'settings',
        placeholder: 'What is 3 + 4?',
        hint: 'Visitors must answer it before sending. It stops simple bots only; the answer is readable in the page.',
      }),
      answer: txt('Answer to the question', { tab: 'settings', showIf: { question: '*' }, placeholder: '7' }),
      label: txt('Form name (for screen readers)', { tab: 'settings', placeholder: 'Contact form' }),
      required_note: txt('Note about required fields', { tab: 'settings', placeholder: '* Required' }),
      anchor: COMMON_FIELDS.anchor,
      class: COMMON_FIELDS.class,
    },
    render(p, ctx, node) {
      if (ctx.formDepth) {
        ctx.warnings.push('A Form cannot be inside another Form, so the inner one is ignored');
        return ctx.children(node);
      }
      const t = target(p, ctx);
      ctx.hasForm = true;
      ctx.formDepth = 1;
      ctx.captcha = p.send === 'web3forms' && !!p.captcha; // drawn by the Submit button, just above itself
      const inner = ctx.children(node);
      ctx.formDepth = 0;
      ctx.captcha = false;
      const kids = [];
      const walk = (n) => (n.children || []).forEach((c) => (kids.push(c), walk(c)));
      walk(node);
      const fields = kids.filter((k) => /^form_/.test(k.type) && k.type !== 'form_submit' && k.type !== 'form_hidden' && !k.props?.hidden);
      if (!kids.some((k) => k.type === 'form_submit' && !k.props?.hidden)) ctx.warnings.push('The Form has no Submit button');
      const names = fields.map((k) =>
        nameOf(k.type === 'form_checkbox' ? { ...k.props, label: plainLabel(k.props?.label) } : k.props || {}),
      );
      const dup = names.find((n, i) => names.indexOf(n) !== i);
      if (dup) ctx.warnings.push(`Form: two fields send under the name “${dup}”`);
      const anyRequired = fields.some((k) => k.props?.required);
      const hidden = t.hidden.map(([n, v]) => tag('input', { type: 'hidden', name: n, value: v })).join('');
      const trap = !t.trap
        ? ''
        : tag(
            'div',
            { class: 'tm-hp', 'aria-hidden': 'true' },
            t.trap.checkbox
              ? tag('input', { type: 'checkbox', name: t.trap.name, tabindex: '-1', autocomplete: 'off' })
              : tag(
                  'label',
                  {},
                  `Leave this empty${tag('input', { type: 'text', name: t.trap.name, tabindex: '-1', autocomplete: 'off' })}`,
                ),
          );
      const note = anyRequired ? tag('p', { class: 'uk-text-meta uk-margin-small-bottom' }, esc(p.required_note || '* Required')) : '';
      const qid = `f-${node.id}-q`;
      const quiz =
        p.question && p.answer
          ? tag(
              'div',
              { class: 'tm-form-field uk-margin-bottom', 'data-kumi-field': true },
              `${tag('label', { class: 'uk-form-label', for: qid }, `${esc(p.question)}${requiredMark}`)}${tag('div', { class: 'uk-form-controls' }, tag('input', { class: 'uk-input', id: qid, type: 'text', required: true, autocomplete: 'off', 'data-kumi-answer': String(p.answer).trim().toLowerCase() }))}`,
            )
          : '';
      if (p.question && !p.answer) ctx.warnings.push('Form: the spam question has no answer, so it was left out');
      const status = tag('div', { class: 'uk-margin', 'data-kumi-status': true, role: 'status', 'aria-live': 'polite' });
      const redirect = p.redirect ? ctx.url(p.redirect) : '';
      return tag(
        'form',
        {
          class: cx('tm-form uk-form-stacked', p.class),
          id: p.anchor,
          action: ctx.editor ? false : t.action || false,
          method: 'post',
          enctype: t.enctype,
          'aria-label': p.label || 'Form',
          'data-kumi-form': t.ajax ? 'ajax' : 'check',
          'data-kumi-min': p.min_time !== false && p.send !== 'mailto' ? '3' : false,
          'data-ok': t.ajax ? p.success_message : false,
          'data-err': t.ajax ? p.error_message : false,
          'data-next': t.ajax && redirect ? redirect : false,
        },
        `${hidden}${trap}${note}${inner}${quiz}${status}`,
      );
    },
  },

  form_input: {
    title: 'Text field',
    group: GROUP,
    inForm: true,
    defaults: { type: 'text', ...COMMON_DEFAULTS },
    fields: {
      ...common('Label'),
      type: sel(
        'Kind of answer',
        [
          ['Text', 'text'],
          ['Email address', 'email'],
          ['Phone number', 'tel'],
          ['Web address', 'url'],
          ['Number', 'number'],
          ['Date', 'date'],
          ['Time', 'time'],
        ],
        FIELD_TAB,
      ),
      placeholder: txt('Placeholder (an example, never the label)', { tab: 'settings' }),
      value: txt('Starting value', { tab: 'settings' }),
      autocomplete: txt('Autocomplete hint', {
        tab: 'settings',
        placeholder: 'name, email, tel, street-address…',
        hint: 'Lets browsers fill the field in, and helps people with motor or memory difficulties.',
      }),
      minlength: num('Shortest length (characters)', { tab: 'settings', showIf: { type: ['text', 'email', 'tel', 'url'] } }),
      maxlength: num('Longest length (characters)', { tab: 'settings', showIf: { type: ['text', 'email', 'tel', 'url'] } }),
      min: txt('Smallest value', { tab: 'settings', showIf: { type: ['number', 'date', 'time'] } }),
      max: txt('Largest value', { tab: 'settings', showIf: { type: ['number', 'date', 'time'] } }),
      pattern: txt('Must match this pattern (regular expression)', { tab: 'settings', showIf: { type: ['text', 'tel'] } }),
      pattern_hint: txt('What the pattern asks for, in words', { tab: 'settings', showIf: { type: ['text', 'tel'] } }),
      size: sel('Size', SIZES, { tab: 'settings' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const id = `f-${node.id}`;
      const type = ['text', 'email', 'tel', 'url', 'number', 'date', 'time'].includes(p.type) ? p.type : 'text';
      const input = tag('input', {
        class: sizeClass(p, 'uk-input'),
        id,
        type,
        name: nameOf(p),
        placeholder: p.placeholder || false,
        value: p.value || false,
        required: !!p.required,
        autocomplete: /^[a-z-]+( [a-z-]+)*$/.test(p.autocomplete || '') ? p.autocomplete : false,
        minlength: type === 'number' ? false : p.minlength || false,
        maxlength: type === 'number' ? false : p.maxlength || false,
        min: ['number', 'date', 'time'].includes(type) ? p.min || false : false,
        max: ['number', 'date', 'time'].includes(type) ? p.max || false : false,
        pattern: p.pattern && ['text', 'tel'].includes(type) && safePattern(p.pattern) ? p.pattern : false,
        title: p.pattern_hint || false,
        'aria-describedby': ariaHelp(p, node),
      });
      return wrap(p, ctx, node, input);
    },
  },

  form_textarea: {
    title: 'Text area',
    group: GROUP,
    inForm: true,
    defaults: { rows: 5, ...COMMON_DEFAULTS },
    fields: {
      ...common('Label'),
      rows: num('Rows (height)', { tab: 'settings' }),
      placeholder: txt('Placeholder', { tab: 'settings' }),
      minlength: num('Shortest length (characters)', { tab: 'settings' }),
      maxlength: num('Longest length (characters)', { tab: 'settings' }),
      size: sel('Size', SIZES, { tab: 'settings' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const area = tag(
        'textarea',
        {
          class: sizeClass(p, 'uk-textarea'),
          id: `f-${node.id}`,
          name: nameOf(p),
          rows: Math.min(Math.max(+p.rows || 5, 2), 30),
          placeholder: p.placeholder || false,
          required: !!p.required,
          minlength: p.minlength || false,
          maxlength: p.maxlength || false,
          'aria-describedby': ariaHelp(p, node),
        },
        '',
      );
      return wrap(p, ctx, node, area);
    },
  },

  form_select: {
    title: 'Dropdown',
    group: GROUP,
    inForm: true,
    defaults: { options: 'Option one\nOption two', placeholder: 'Choose…', ...COMMON_DEFAULTS },
    fields: {
      ...common('Label'),
      options: area('Choices, one per line', {
        tab: 'content',
        rows: 5,
        hint: 'To send a different value than the one shown, write Shown text|value.',
      }),
      placeholder: txt('First, empty choice', {
        tab: 'settings',
        hint: 'Shown until a choice is made. Leave empty to preselect the first choice.',
      }),
      size: sel('Size', SIZES, { tab: 'settings' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const opts = optionsOf(p.options)
        .map((o) => tag('option', { value: o.value }, esc(o.label)))
        .join('');
      const empty = p.placeholder ? `<option value="">${esc(p.placeholder)}</option>` : ''; // the empty value is what makes "required" work
      const select = tag(
        'select',
        {
          class: sizeClass(p, 'uk-select'),
          id: `f-${node.id}`,
          name: nameOf(p),
          required: !!p.required,
          'aria-describedby': ariaHelp(p, node),
        },
        empty + opts,
      );
      return wrap(p, ctx, node, select);
    },
  },

  form_radio: {
    title: 'Choose one',
    group: GROUP,
    inForm: true,
    defaults: { options: 'Option one\nOption two', ...COMMON_DEFAULTS },
    fields: {
      ...common('Question'),
      options: area('Choices, one per line', {
        tab: 'content',
        rows: 5,
        hint: 'To send a different value than the one shown, write Shown text|value.',
      }),
      inline: chk('Side by side', { tab: 'settings' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      return choices(p, ctx, node, 'radio');
    },
  },

  form_checkboxes: {
    title: 'Choose several',
    group: GROUP,
    inForm: true,
    defaults: { options: 'Option one\nOption two', ...COMMON_DEFAULTS },
    fields: {
      ...common('Question'),
      options: area('Choices, one per line', {
        tab: 'content',
        rows: 5,
        hint: 'To send a different value than the one shown, write Shown text|value.',
      }),
      inline: chk('Side by side', { tab: 'settings' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      return choices(p, ctx, node, 'checkbox');
    },
  },

  form_checkbox: {
    title: 'Checkbox',
    group: GROUP,
    inForm: true,
    defaults: { label: 'I agree', value: 'yes', ...COMMON_DEFAULTS },
    fields: {
      label: txt('Text next to the box', {
        ...FIELD_TAB,
        hint: 'You can link inside it: I agree to the [privacy policy](/privacy).',
      }),
      name: txt('Field name', { tab: 'settings', hint: 'Leave empty to use the text.' }),
      value: txt('Value sent when checked', { tab: 'settings' }),
      help: txt('Help text', FIELD_TAB),
      required: chk('Required (must be checked)', FIELD_TAB),
      ...COMMON_FIELDS,
    },
    render(p, ctx, node) {
      const id = `f-${node.id}`;
      if (!ctx.formDepth) ctx.warnings.push('A checkbox only works inside a Form element');
      const box = tag('input', {
        class: 'uk-checkbox',
        id,
        type: 'checkbox',
        name: nameOf({ ...p, label: plainLabel(p.label) }),
        value: p.value || 'yes',
        required: !!p.required,
        'aria-describedby': ariaHelp(p, node),
      });
      const label = tag('label', { for: id }, `${box} ${inline(p.label)}${p.required ? requiredMark : ''}`);
      const help = p.help ? tag('div', { class: 'uk-text-meta uk-margin-small-top', id: `${id}-h` }, esc(p.help)) : '';
      return root(p, 'div', 'tm-form-field', { 'data-kumi-field': true }, label + help);
    },
  },

  form_hidden: {
    title: 'Hidden value',
    group: GROUP,
    inForm: true,
    defaults: {},
    fields: {
      name: txt('Field name', { tab: 'content' }),
      value: txt('Value', { tab: 'content', hint: 'Sent with every submission but not shown, e.g. which page the form is on.' }),
    },
    render(p, ctx) {
      if (!ctx.formDepth) ctx.warnings.push('A hidden value only works inside a Form element');
      return /^[\w.-]+$/.test(p.name || '') ? tag('input', { type: 'hidden', name: p.name, value: p.value || '' }) : '';
    },
  },

  form_submit: {
    title: 'Submit button',
    group: GROUP,
    inForm: true,
    defaults: { text: 'Send', style: 'primary', ...COMMON_DEFAULTS },
    fields: {
      text: txt('Button text', { tab: 'content' }),
      style: sel(
        'Style',
        [
          ['Primary', 'primary'],
          ['Secondary', 'secondary'],
          ['Default', 'default'],
          ['Danger', 'danger'],
          ['Text', 'text'],
        ],
        { tab: 'settings' },
      ),
      size: sel('Size', SIZES, { tab: 'settings' }),
      fullwidth: chk('Full width', { tab: 'settings' }),
      ...COMMON_FIELDS,
    },
    render(p, ctx) {
      if (!ctx.formDepth) ctx.warnings.push('A Submit button only works inside a Form element');
      const b = tag(
        'button',
        {
          type: ctx.editor ? 'button' : 'submit',
          class: cx(btnClass(p.style), p.size && `uk-button-${p.size}`, p.fullwidth && 'uk-width-1-1'),
        },
        esc(p.text || 'Send'),
      );
      // Web3Forms' own hCaptcha: their script (loaded by the page script when the form comes into view) fills this in
      const captcha = !ctx.captcha
        ? ''
        : tag(
            'div',
            { class: 'tm-form-field uk-margin-bottom', 'data-kumi-field': true },
            ctx.editor
              ? tag('div', { class: 'uk-placeholder uk-text-meta uk-margin-remove' }, 'The captcha appears here on the published site.')
              : `${tag('div', { class: 'h-captcha', 'data-captcha': 'true', tabindex: '-1' })}<noscript>This form needs JavaScript to send.</noscript>`,
          );
      return captcha + root(p, 'div', 'tm-form-submit', {}, b);
    },
  },
};

function choices(p, ctx, node, kind) {
  const id = `f-${node.id}`;
  const name = nameOf(p);
  const items = optionsOf(p.options).map((o, i) => {
    const input = tag('input', {
      class: kind === 'radio' ? 'uk-radio' : 'uk-checkbox',
      type: kind,
      name,
      value: o.value,
      id: `${id}-${i}`,
      required: kind === 'radio' && !!p.required,
    });
    return `<div>${tag('label', {}, `${input} ${esc(o.label)}`)}</div>`;
  });
  const list = tag(
    'div',
    { class: cx('uk-grid-small', p.inline ? 'uk-child-width-auto' : 'uk-child-width-1-1'), 'uk-grid': true },
    items.join(''),
  );
  const control = tag('div', { class: 'uk-form-controls uk-form-controls-text' }, list);
  // a required group of boxes needs at least one checked; the page script checks it (radios use the browser's own rule)
  const extra = kind === 'checkbox' && p.required ? { 'data-required': 'Please choose at least one.' } : {};
  return wrap(p, ctx, node, control, { legend: true, extra });
}

// Only simple patterns: the browser compiles it, and a bad one just stops matching, but keep it clear of markup.
function safePattern(s) {
  if (String(s).length > 200 || /[<>"]/.test(s)) return false;
  try {
    new RegExp(`^(?:${s})$`, 'v');
    return true;
  } catch {
    try {
      new RegExp(`^(?:${s})$`, 'u');
      return true;
    } catch {
      return false;
    }
  }
}

// Where the answers go, from the Form's settings: { action, enctype, hidden: [[name, value]], trap: {name, checkbox}, ajax }
export function target(p, ctx) {
  const warn = (m) => ctx.warnings.push(`Form: ${m}`);
  const subject = String(p.subject || '').slice(0, 200);
  const out = { action: '', enctype: undefined, hidden: [], trap: null, ajax: false };
  if (p.send === 'mailto') {
    if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(p.mailto_to || '')) warn('add the email address the answers go to');
    else out.action = `mailto:${p.mailto_to}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`;
    out.enctype = 'text/plain';
    return out;
  }
  out.ajax = p.ajax !== false;
  if (p.send === 'web3forms') {
    const key = String(p.web3forms_key || ctx.site?.settings?.web3formsKey || '').trim();
    if (!/^[0-9a-f-]{20,64}$/i.test(key)) warn('add your Web3Forms access key, on the Form or in Site settings');
    else {
      out.action = 'https://api.web3forms.com/submit';
      out.hidden.push(['access_key', key]);
    }
    if (subject) out.hidden.push(['subject', subject]);
    if (p.honeypot !== false) out.trap = { name: 'botcheck', checkbox: true };
  } else if (p.send === 'custom') {
    if (!/^https:\/\/[^\s"'<>]+$/i.test(p.endpoint || '')) warn('the address that receives the form must start with https://');
    else out.action = p.endpoint;
    if (subject) out.hidden.push(['subject', subject]);
    if (p.honeypot !== false) out.trap = { name: '_gotcha' };
  } else {
    if (!/^[\w-]{3,60}$/.test(p.formspree_id || '')) warn('add your Formspree form ID');
    else out.action = `https://formspree.io/f/${p.formspree_id}`;
    if (subject) out.hidden.push(['_subject', subject]);
    if (p.honeypot !== false) out.trap = { name: '_gotcha' };
  }
  return out;
}
