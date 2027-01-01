// Compiles UIkit's Less source with the variables/overrides stored in site/settings.json.
// Approach: import UIkit's Less, then override its variables
// (Less variables are lazy, so definitions placed after the import are the ones used).

import fs from 'node:fs';
import path from 'node:path';
import less from 'less';
import { ROOT, SITE, readJson } from './render.mjs';
import { looksLess } from '../editor/looks.js'; // shared with the editor's Look picker
import { tagsLess } from '../editor/tags.js';

const UIKIT_LESS = path.join(ROOT, 'node_modules/uikit/src/less/uikit.theme.less');

// Curated variable list shown in the editor's Theme screen. Anything else can go in
// "Custom Less" or the free-form variable list.
// Choices for settings that only make sense as a menu (value, label).
const TRANSFORM = [
  ['none', 'None'],
  ['uppercase', 'UPPERCASE'],
  ['capitalize', 'Capitalize'],
  ['lowercase', 'lowercase'],
];
const WEIGHT = [
  ['300', 'Light (300)'],
  ['400', 'Regular (400)'],
  ['500', 'Medium (500)'],
  ['600', 'Semi-bold (600)'],
  ['700', 'Bold (700)'],
  ['800', 'Extra-bold (800)'],
];
const UNDERLINE = [
  ['none', 'None'],
  ['underline', 'Underline'],
];

export const THEME_GROUPS = [
  {
    group: 'Colors',
    vars: [
      ['@global-color', 'Text color', 'color', '#666'],
      ['@global-emphasis-color', 'Emphasis / headings', 'color', '#333'],
      ['@global-muted-color', 'Muted text', 'color', '#666'],
      ['@global-link-color', 'Link color', 'color', '#1e87f0'],
      ['@global-link-hover-color', 'Link hover', 'color', '#0f6ecd'],
      ['@global-border', 'Border color', 'color', '#e5e5e5'],
      ['@global-background', 'Page background (light mode)', 'color', '#fff'],
      ['@global-muted-background', 'Muted background', 'color', '#f8f8f8'],
      ['@global-primary-background', 'Primary', 'color', '#1e87f0'],
      ['@global-secondary-background', 'Secondary', 'color', '#222'],
      ['@global-success-background', 'Success', 'color', '#32d296'],
      ['@global-warning-background', 'Warning', 'color', '#faa05a'],
      ['@global-danger-background', 'Danger', 'color', '#f0506e'],
    ],
  },
  {
    // Primary and Secondary each have a base color (above) and three colors worked out from it. Set one only to change the worked-out value.
    group: 'Color roles',
    vars: [
      ['@role-primary-hover', 'Primary hover', 'color', 'darken(@button-primary-background, 5%)'],
      ['@role-primary-active', 'Primary pressed', 'color', 'darken(@button-primary-background, 10%)'],
      ['@role-primary-text', 'Text on Primary', 'color', '@global-inverse-color'],
      ['@role-secondary-hover', 'Secondary hover', 'color', 'darken(@button-secondary-background, 5%)'],
      ['@role-secondary-active', 'Secondary pressed', 'color', 'darken(@button-secondary-background, 10%)'],
      ['@role-secondary-text', 'Text on Secondary', 'color', '@global-inverse-color'],
      // the same colors on dark pages and dark sections ("automatic" text: buttons keep UIkit's gray, Looks their near-black)
      ['@role-primary-dark', 'Primary', 'color', '@inverse-global-primary-background'],
      ['@role-primary-dark-hover', 'Primary hover', 'color', 'darken(@inverse-button-primary-background, 5%)'],
      ['@role-primary-dark-active', 'Primary pressed', 'color', 'darken(@inverse-button-primary-background, 10%)'],
      ['@role-primary-dark-text', 'Text on Primary', 'color', 'automatic'],
      ['@role-secondary-dark', 'Secondary', 'color', '@inverse-global-primary-background'],
      ['@role-secondary-dark-hover', 'Secondary hover', 'color', 'darken(@inverse-button-secondary-background, 5%)'],
      ['@role-secondary-dark-active', 'Secondary pressed', 'color', 'darken(@inverse-button-secondary-background, 10%)'],
      ['@role-secondary-dark-text', 'Text on Secondary', 'color', 'automatic'],
    ],
  },
  {
    group: 'Dark mode colors (used when Mode is Dark)',
    vars: [
      ['@page-background', 'Page background', 'color', '#1b1d22'],
      ['@page-muted-background', 'Muted / panel background', 'color', '#23262d'],
      ['@page-background-end', 'Page gradient end (optional)', 'color', ''],
      ['@inverse-global-color', 'Text color', 'color', 'rgba(255,255,255,.9)'],
      ['@inverse-global-emphasis-color', 'Headings', 'color', '#fff'],
      ['@inverse-global-muted-color', 'Muted text', 'color', 'rgba(255,255,255,.85)'],
      ['@inverse-global-border', 'Border', 'color', 'rgba(255,255,255,.2)'],
      ['@inverse-base-link-color', 'Link color', 'color', '#fff'],
      ['@inverse-base-link-hover-color', 'Link hover', 'color', '#fff'],
      ['@inverse-navbar-nav-item-color', 'Menu link', 'color', 'rgba(255,255,255,.7)'],
      ['@inverse-navbar-nav-item-hover-color', 'Menu link hover', 'color', '#fff'],
      ['@inverse-navbar-nav-item-active-color', 'Menu link active', 'color', '#fff'],
      ['@inverse-subnav-item-color', 'Subnav link', 'color', 'rgba(255,255,255,.5)'],
      ['@inverse-subnav-item-hover-color', 'Subnav link hover', 'color', '#fff'],
      ['@inverse-button-default-hover-background', 'Default hover bg', 'color', 'rgba(255,255,255,.1)'],
      ['@inverse-button-primary-hover-background', 'Primary hover bg', 'color', '#f2f2f2'],
      ['@section-muted-background', 'Muted section background', 'color', '@page-muted-background'],
    ],
  },
  {
    group: 'Fonts (install fonts under the Fonts tab)',
    vars: [
      [
        '@global-font-family',
        'Body font',
        'font',
        "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
      ],
      ['@base-heading-font-family', 'Heading font', 'font', '@global-font-family'],
      ['@navbar-nav-item-font-family', 'Menu font', 'font', '@global-font-family'],
      ['@base-body-font-weight', 'Body weight', 'select', 'normal', WEIGHT],
      ['@base-heading-font-weight', 'Heading weight', 'select', 'normal', WEIGHT],
    ],
  },
  {
    group: 'Body & Headings',
    vars: [
      ['@global-font-size', 'Body font size', 'text', '16px'],
      ['@global-line-height', 'Body line height', 'text', '1.5'],
      ['@base-h1-font-size-m', 'H1 size (desktop)', 'text', '2.625rem'],
      ['@base-h1-font-size', 'H1 size (mobile)', 'text', '@base-h1-font-size-m * 0.85'],
      ['@base-h2-font-size-m', 'H2 size (desktop)', 'text', '2rem'],
      ['@base-h2-font-size', 'H2 size (mobile)', 'text', '@base-h2-font-size-m * 0.85'],
      ['@base-h3-font-size', 'H3 size', 'text', '1.5rem'],
      ['@base-h4-font-size', 'H4 size', 'text', '1.25rem'],
      ['@base-h5-font-size', 'H5 size', 'text', '16px'],
      ['@base-h6-font-size', 'H6 size', 'text', '0.875rem'],
      ['@base-heading-text-transform', 'Heading text transform', 'select', 'none', TRANSFORM],
      ['@tm-heading-spacing', 'Heading letter spacing (e.g. 0.02em)', 'text', 'normal'],
      ['@base-heading-color', 'Heading color', 'color', '@global-emphasis-color'],
      ['@text-lead-font-size', 'Lead text size', 'text', '1.5rem'],
      ['@text-lead-line-height', 'Lead text line height', 'text', '1.5'],
      ['@global-small-font-size', 'Small text size', 'text', '0.875rem'],
      ['@text-meta-font-size', 'Meta text size', 'text', '@global-small-font-size'],
      ['@text-meta-line-height', 'Meta text line height', 'text', '1.4'],
      ['@text-meta-color', 'Meta text color', 'color', '@global-muted-color'],
    ],
  },
  {
    group: 'Links',
    vars: [
      ['@base-link-color', 'Link color in text', 'color', '@global-link-color'],
      ['@base-link-hover-color', 'Link hover in text', 'color', '@global-link-hover-color'],
      ['@base-link-text-decoration', 'Link underline', 'select', 'none', UNDERLINE],
      ['@base-link-hover-text-decoration', 'Link hover underline', 'select', 'underline', UNDERLINE],
    ],
  },
  {
    group: 'Buttons',
    vars: [
      ['@button-font-size', 'Font size', 'text', '@global-font-size'],
      ['@button-text-transform', 'Text transform', 'select', 'uppercase', TRANSFORM],
      ['@tm-button-weight', 'Font weight', 'select', 'normal', WEIGHT],
      ['@tm-button-spacing', 'Letter spacing (e.g. 0.05em)', 'text', 'normal'],
      ['@button-small-font-size', 'Small button font size', 'text', '@global-small-font-size'],
      ['@button-border-radius', 'Corner radius', 'text', '0'],
      ['@button-border-width', 'Border width', 'text', '1px'],
      ['@button-padding-horizontal', 'Horizontal padding', 'text', '@global-gutter'],
      ['@button-line-height', 'Height', 'text', '@global-control-height'],
      ['@button-default-background', 'Default bg', 'color', '#f8f8f8'],
      ['@button-default-color', 'Default text', 'color', '@global-emphasis-color'],
      ['@button-default-hover-background', 'Default hover bg', 'color', '#ebebeb'],
      ['@button-default-hover-color', 'Default hover text', 'color', '@global-emphasis-color'],
      ['@button-default-border', 'Default border color', 'color', '@global-border'],
      ['@button-default-hover-border', 'Default hover border color', 'color', 'darken(@global-border, 20%)'],
      ['@tm-btn-default-border-width', 'Default border thickness', 'text', '@button-border-width'],
      ['@tm-btn-default-hover-border-width', 'Default hover border thickness', 'text', '@tm-btn-default-border-width'],
      ['@button-primary-background', 'Primary bg', 'color', '@global-primary-background'],
      ['@button-primary-color', 'Primary text', 'color', '@global-inverse-color'],
      ['@button-primary-hover-background', 'Primary hover bg', 'color', 'darken(@button-primary-background, 5%)'],
      ['@button-primary-hover-color', 'Primary hover text', 'color', '@global-inverse-color'],
      ['@button-primary-border', 'Primary border color', 'color', 'transparent'],
      ['@button-primary-hover-border', 'Primary hover border color', 'color', 'transparent'],
      ['@tm-btn-primary-border-width', 'Primary border thickness', 'text', '@button-border-width'],
      ['@tm-btn-primary-hover-border-width', 'Primary hover border thickness', 'text', '@tm-btn-primary-border-width'],
      ['@button-secondary-background', 'Secondary bg', 'color', '@global-secondary-background'],
      ['@button-secondary-hover-color', 'Secondary hover text', 'color', '@global-inverse-color'],
      ['@button-secondary-border', 'Secondary border color', 'color', 'transparent'],
      ['@button-secondary-hover-border', 'Secondary hover border color', 'color', 'transparent'],
      ['@tm-btn-secondary-border-width', 'Secondary border thickness', 'text', '@button-border-width'],
      ['@tm-btn-secondary-hover-border-width', 'Secondary hover border thickness', 'text', '@tm-btn-secondary-border-width'],
      ['@inverse-button-default-background', 'Default bg', 'color', 'transparent'],
      ['@inverse-button-default-color', 'Default text', 'color', '#fff'],
      ['@inverse-button-default-hover-color', 'Default hover text', 'color', '@inverse-global-inverse-color'],
      ['@inverse-button-primary-background', 'Primary bg', 'color', '#fff'],
      ['@inverse-button-primary-color', 'Primary text', 'color', '#666'],
      ['@inverse-button-primary-hover-color', 'Primary hover text', 'color', '@inverse-global-inverse-color'],
      ['@inverse-button-secondary-hover-color', 'Secondary hover text', 'color', '@inverse-global-inverse-color'],
      ['@inverse-button-secondary-background', 'Secondary bg', 'color', '@inverse-global-primary-background'],
      ['@inverse-button-secondary-color', 'Secondary text', 'color', '@inverse-global-inverse-color'],
      ['@inverse-button-secondary-hover-background', 'Secondary hover bg', 'color', '#f2f2f2'],
      ['@tm-inv-btn-default-border', 'Default border color', 'color', '@inverse-global-color'],
      ['@tm-inv-btn-default-border-width', 'Default border thickness', 'text', '@tm-btn-default-border-width'],
      ['@tm-inv-btn-default-hover-border', 'Default hover border color', 'color', '@inverse-global-emphasis-color'],
      ['@tm-inv-btn-default-hover-border-width', 'Default hover border thickness', 'text', '@tm-inv-btn-default-border-width'],
      ['@tm-inv-btn-primary-border', 'Primary border color', 'color', '@button-primary-border'],
      ['@tm-inv-btn-primary-border-width', 'Primary border thickness', 'text', '@tm-btn-primary-border-width'],
      ['@tm-inv-btn-primary-hover-border', 'Primary hover border color', 'color', '@button-primary-hover-border'],
      ['@tm-inv-btn-primary-hover-border-width', 'Primary hover border thickness', 'text', '@tm-inv-btn-primary-border-width'],
      ['@tm-inv-btn-secondary-border', 'Secondary border color', 'color', '@button-secondary-border'],
      ['@tm-inv-btn-secondary-border-width', 'Secondary border thickness', 'text', '@tm-btn-secondary-border-width'],
      ['@tm-inv-btn-secondary-hover-border', 'Secondary hover border color', 'color', '@button-secondary-hover-border'],
      ['@tm-inv-btn-secondary-hover-border-width', 'Secondary hover border thickness', 'text', '@tm-inv-btn-secondary-border-width'],
    ],
  },
  {
    group: 'Menu (navbar)',
    vars: [
      ['@navbar-background', 'Background', 'color', '#fff'],
      ['@navbar-nav-item-height', 'Item height', 'text', '80px'],
      ['@navbar-nav-item-padding-horizontal', 'Item padding', 'text', '0'],
      ['@navbar-nav-item-font-size', 'Font size', 'text', '0.875rem'],
      ['@navbar-nav-item-text-transform', 'Text transform', 'select', 'uppercase', TRANSFORM],
      ['@tm-nav-weight', 'Font weight', 'select', 'normal', WEIGHT],
      ['@tm-nav-spacing', 'Letter spacing (e.g. 0.1em)', 'text', 'normal'],
      ['@navbar-nav-item-color', 'Link color', 'color', '#666'],
      ['@navbar-nav-item-hover-color', 'Link hover', 'color', '#666'],
      ['@navbar-nav-item-onclick-color', 'Link pressed', 'color', '#333'],
      ['@navbar-nav-item-active-color', 'Link active', 'color', '#333'],
      ['@tm-nav-line-width', 'Active line thickness (0 = none)', 'text', '0px'],
      ['@tm-nav-line-offset', 'Active line distance below text', 'text', '8px'],
      ['@tm-nav-line-color', 'Active line color', 'color', 'currentColor'],
      ['@navbar-dropdown-background', 'Dropdown background', 'color', '@global-muted-background'],
      ['@navbar-dropdown-width', 'Dropdown width', 'text', '200px'],
      ['@navbar-dropdown-padding', 'Dropdown padding', 'text', '15px'],
      ['@navbar-dropdown-nav-item-color', 'Dropdown link', 'color', '@global-muted-color'],
      ['@navbar-dropdown-nav-item-hover-color', 'Dropdown link hover', 'color', '@global-color'],
      ['@navbar-dropdown-nav-item-active-color', 'Dropdown link active', 'color', '@global-emphasis-color'],
      ['@navbar-dropdown-nav-header-color', 'Dropdown heading color', 'color', '@global-emphasis-color'],
      ['@navbar-toggle-color', 'Mobile menu button color', 'color', '@global-muted-color'],
      ['@navbar-toggle-hover-color', 'Mobile menu button hover', 'color', '@global-color'],
      ['@navbar-dropdown-nav-font-size', 'Dropdown font size', 'text', '@global-font-size'],
    ],
  },
  {
    group: 'Lines and labels',
    vars: [
      ['@tm-line-color', 'Line color (Line above option)', 'color', '@global-border'],
      ['@tm-line-width', 'Thin line thickness', 'text', '1px'],
      ['@tm-line-thick-width', 'Thick line thickness', 'text', '2px'],
      ['@tm-line-space', 'Space above and below a line', 'text', '24px'],
      ['@tm-label-font-family', 'Label font', 'font', '@base-heading-font-family'],
      ['@tm-label-size', 'Label size', 'text', '0.8rem'],
      ['@tm-label-weight', 'Label weight', 'select', '500', WEIGHT],
      ['@tm-label-spacing', 'Label letter spacing', 'text', '0.2em'],
      ['@tm-label-transform', 'Label text transform', 'select', 'uppercase', TRANSFORM],
    ],
  },
  {
    group: 'Header and footer lines',
    vars: [
      ['@tm-header-line-width', 'Line under the header (0 = none)', 'text', '0px'],
      ['@tm-header-line-color', 'Header line color', 'color', '@global-border'],
      ['@tm-footer-line-width', 'Line above the footer (0 = none)', 'text', '0px'],
      ['@tm-footer-line-color', 'Footer line color', 'color', '@global-border'],
    ],
  },
  {
    group: 'Hotspot pop-ups (only when "Show pop-up border" is on)',
    vars: [
      ['@tm-hs-border-light', 'Border color (light pop-ups)', 'color', '#d0d0d6'],
      ['@tm-hs-border-dark', 'Border color (dark pop-ups)', 'color', '#4a4a50'],
      ['@tm-hs-border-width', 'Border thickness', 'text', '1px'],
    ],
  },
  {
    group: 'Tabs (switcher navigation)',
    vars: [
      ['@tab-item-text-transform', 'Text transform', 'select', 'uppercase', TRANSFORM],
      ['@tab-item-font-size', 'Font size', 'text', '@global-small-font-size'],
      ['@tab-item-color', 'Tab color', 'color', '@global-muted-color'],
      ['@tab-item-hover-color', 'Tab hover', 'color', '@global-color'],
      ['@tab-item-active-color', 'Tab active', 'color', '@global-emphasis-color'],
      ['@tab-item-active-border', 'Active underline', 'color', '@global-primary-background'],
      ['@tab-border', 'Line under the tabs', 'color', '@global-border'],
      ['@tab-item-padding-horizontal', 'Tab padding horizontal', 'text', '10px'],
      ['@tab-item-padding-vertical', 'Tab padding vertical', 'text', '5px'],
      ['@tab-margin-horizontal', 'Space between tabs', 'text', '20px'],
    ],
  },
  {
    group: 'Menu lists (Menu element: subnav and nav)',
    vars: [
      ['@subnav-item-color', 'Subnav link', 'color', '@global-muted-color'],
      ['@subnav-item-hover-color', 'Subnav link hover', 'color', '@global-color'],
      ['@subnav-item-active-color', 'Subnav link active', 'color', '@global-emphasis-color'],
      ['@subnav-divider-border', 'Subnav divider line', 'color', '@global-border'],
      ['@subnav-margin-horizontal', 'Subnav spacing', 'text', '20px'],
      ['@subnav-pill-item-border-radius', 'Pill corners', 'text', '@button-border-radius'],
      ['@subnav-pill-item-hover-background', 'Pill hover background', 'color', '@global-muted-background'],
      ['@subnav-pill-item-active-background', 'Pill active background', 'color', '@global-primary-background'],
      ['@subnav-pill-item-active-color', 'Pill active text', 'color', '#fff'],
      ['@nav-default-item-active-color', 'Nav default active', 'color', '@global-emphasis-color'],
      ['@nav-default-header-color', 'Nav default header', 'color', '@global-emphasis-color'],
      ['@nav-default-divider-border', 'Nav default divider', 'color', '@global-border'],
      ['@nav-primary-item-color', 'Nav primary link', 'color', '@global-muted-color'],
      ['@nav-primary-item-hover-color', 'Nav primary hover', 'color', '@global-color'],
      ['@nav-primary-item-active-color', 'Nav primary active', 'color', '@global-emphasis-color'],
    ],
  },
  {
    group: 'Offcanvas (mobile menu)',
    vars: [
      ['@offcanvas-bar-background', 'Background', 'color', '@global-secondary-background'],
      ['@offcanvas-bar-width', 'Width', 'text', '270px'],
      ['@offcanvas-bar-padding-vertical', 'Padding vertical', 'text', '20px'],
      ['@offcanvas-bar-padding-horizontal', 'Padding horizontal', 'text', '20px'],
      ['@nav-default-font-size', 'Menu font size', 'text', '@global-font-size'],
      ['@nav-default-item-color', 'Menu link color', 'color', '@global-muted-color'],
      ['@nav-default-item-hover-color', 'Menu link hover', 'color', '@global-color'],
    ],
  },
  {
    group: 'Layout & spacing (global)',
    vars: [
      ['@container-max-width', 'Container max width', 'text', '1200px'],
      ['@container-large-max-width', 'Container large max width', 'text', '1400px'],
      ['@container-padding-horizontal', 'Container padding (mobile)', 'text', '15px'],
      ['@container-padding-horizontal-s', 'Container padding ≥ s', 'text', '30px'],
      ['@container-padding-horizontal-m', 'Container padding ≥ m', 'text', '40px'],
      ['@section-padding-vertical', 'Section padding', 'text', '40px'],
      ['@section-padding-vertical-m', 'Section padding ≥ m', 'text', '70px'],
      ['@global-margin', 'Default margin', 'text', '20px'],
      ['@global-gutter', 'Grid gutter', 'text', '30px'],
      ['@card-default-background', 'Card background', 'color', '#fff'],
      ['@card-body-padding-horizontal', 'Card body padding', 'text', '30px'],
    ],
  },
  {
    group: 'Progress bar',
    vars: [
      ['@progress-height', 'Bar height', 'text', '15px'],
      ['@progress-background', 'Track color', 'color', '#f8f8f8'],
      ['@progress-bar-background', 'Bar color', 'color', '#1e87f0'],
    ],
  },
  {
    group: 'Corner radius (other components)',
    vars: [
      ['@card-border-radius', 'Cards', 'text', '0'],
      ['@form-border-radius', 'Form fields (inputs, selects, text areas)', 'text', '0'],
      ['@label-border-radius', 'Labels', 'text', '2px'],
      ['@badge-border-radius', 'Badges', 'text', '500px'],
      ['@dropdown-border-radius', 'Dropdowns and navbar dropdowns', 'text', '0'],
      ['@modal-border-radius', 'Modal dialogs', 'text', '0'],
      ['@border-rounded-border-radius', 'Images and boxes with “Rounded” border', 'text', '5px'],
    ],
  },
];

// How the Style panel arranges those variables for people. THEME_GROUPS above is the list of variables (and what the
// theme compiler and the MCP connector use); this only sets the layout of the panel: sections, sub-heads, and the order inside.
// A variable listed twice is shown in both places and kept in step (e.g. Body font size in Theme and in Headings & Text).
const inGroup = (group, pred = () => true) =>
  (THEME_GROUPS.find((g) => g.group.replace(/ \(.*/, '') === group)?.vars || []).map((v) => v[0]).filter(pred);
const ex = (re) => (n) => re.test(n);
const not = (re) => (n) => !re.test(n);
const only = (...names) => names.map((n) => '@' + n);
export const STYLE_LAYOUT = [
  {
    section: 'Theme',
    subs: [
      {
        name: 'Default colors',
        note: 'The page itself: its background, text, headings and lines.',
        vars: only('global-background', 'global-color', 'global-emphasis-color', 'global-border'),
      },
      { name: 'Muted colors', vars: only('global-muted-background', 'global-muted-color') },
      {
        name: 'Primary colors',
        note: 'Primary buttons, active tabs and pills. Hover, pressed and text follow the color unless you set them.',
        vars: only('global-primary-background', 'role-primary-hover', 'role-primary-active', 'role-primary-text'),
      },
      {
        name: 'Secondary colors',
        note: 'Secondary buttons and dark sections.',
        vars: only('global-secondary-background', 'role-secondary-hover', 'role-secondary-active', 'role-secondary-text'),
      },
      { name: 'Status colors', vars: only('global-success-background', 'global-warning-background', 'global-danger-background') },
      { name: 'Fonts', vars: inGroup('Fonts') },
      {
        name: 'Links',
        vars: [...only('global-link-color', 'global-link-hover-color'), ...inGroup('Links')],
      },
      { name: 'Body text', vars: only('global-font-size', 'global-line-height') },
      { name: 'Site width', vars: only('container-max-width', 'container-large-max-width') },
    ],
  },
  {
    section: 'Dark Mode & Dark Areas',
    subs: [
      {
        name: 'Page and text',
        note: 'Colors for Dark mode and for dark sections inside a light site.',
        vars: [
          ...only('page-background', 'page-muted-background', 'page-background-end', 'section-muted-background'),
          ...inGroup('Dark mode colors', ex(/^@inverse-global/)),
        ],
      },
      {
        name: 'Color roles in dark areas',
        note: 'Primary and Secondary on dark pages and dark sections: buttons and Looks follow these.',
        vars: only(
          'role-primary-dark',
          'role-primary-dark-hover',
          'role-primary-dark-active',
          'role-primary-dark-text',
          'role-secondary-dark',
          'role-secondary-dark-hover',
          'role-secondary-dark-active',
          'role-secondary-dark-text',
        ),
      },
      { name: 'Links', vars: inGroup('Dark mode colors', ex(/^@inverse-base-link/)) },
      { name: 'Menu', vars: inGroup('Dark mode colors', ex(/^@inverse-navbar/)) },
      { name: 'Subnav and side menus', vars: inGroup('Dark mode colors', ex(/^@inverse-subnav/)) },
      {
        name: 'Buttons',
        vars: only(
          'inverse-button-default-background',
          'inverse-button-default-color',
          'tm-inv-btn-default-border',
          'tm-inv-btn-default-border-width',
          'inverse-button-default-hover-background',
          'inverse-button-default-hover-color',
          'tm-inv-btn-default-hover-border',
          'tm-inv-btn-default-hover-border-width',
          'inverse-button-primary-background',
          'inverse-button-primary-color',
          'tm-inv-btn-primary-border',
          'tm-inv-btn-primary-border-width',
          'inverse-button-primary-hover-background',
          'inverse-button-primary-hover-color',
          'tm-inv-btn-primary-hover-border',
          'tm-inv-btn-primary-hover-border-width',
          'inverse-button-secondary-background',
          'inverse-button-secondary-color',
          'tm-inv-btn-secondary-border',
          'tm-inv-btn-secondary-border-width',
          'inverse-button-secondary-hover-background',
          'inverse-button-secondary-hover-color',
          'tm-inv-btn-secondary-hover-border',
          'tm-inv-btn-secondary-hover-border-width',
        ),
      },
    ],
  },
  {
    section: 'Headings & Text',
    subs: [
      {
        name: 'Headings',
        vars: inGroup('Body & Headings', (n) => /^@(base-h\d|base-heading|tm-heading)/.test(n)),
      },
      { name: 'Body text', vars: only('global-font-size', 'global-line-height') },
      {
        name: 'Lead, small and meta text',
        vars: inGroup('Body & Headings', ex(/^@(text-lead|global-small|text-meta)/)),
      },
    ],
  },
  {
    section: 'Layout & Spacing',
    subs: [
      {
        name: 'Containers',
        vars: [...only('container-max-width', 'container-large-max-width'), ...inGroup('Layout & spacing', ex(/^@container-padding/))],
      },
      { name: 'Sections', vars: inGroup('Layout & spacing', ex(/^@section/)) },
      { name: 'Spacing', vars: only('global-margin', 'global-gutter') },
    ],
  },
  {
    section: 'Buttons',
    subs: [
      {
        name: 'Text and shape',
        vars: inGroup('Buttons', (n) => !/^@(inverse-|tm-inv-|(tm-btn|button)-(default|primary|secondary))/.test(n)),
      },
      { name: 'Default button', vars: inGroup('Buttons', ex(/^@(tm-btn|button)-default/)) },
      { name: 'Primary button', vars: inGroup('Buttons', ex(/^@(tm-btn|button)-primary/)) },
      { name: 'Secondary button', vars: inGroup('Buttons', ex(/^@(tm-btn|button)-secondary/)) },
    ],
  },
  { section: 'Cards', subs: [{ name: '', vars: only('card-default-background', 'card-body-padding-horizontal', 'card-border-radius') }] },
  {
    section: 'Menu',
    subs: [
      { name: 'Main menu', vars: inGroup('Menu', (n) => !/dropdown|toggle/.test(n)) },
      { name: 'Dropdowns', vars: [...inGroup('Menu', ex(/dropdown/)), ...only('dropdown-border-radius')] },
      { name: 'Subnav and side menus', vars: inGroup('Menu lists') },
    ],
  },
  {
    section: 'Other Navigation',
    subs: [{ name: 'Tabs', vars: inGroup('Tabs') }],
  },
  {
    section: 'Offcanvas',
    subs: [
      { name: 'Panel', vars: inGroup('Offcanvas', not(/^@nav-default/)) },
      {
        name: 'Menu inside the panel',
        note: 'Shared with the side-menu lists under Menu.',
        vars: inGroup('Offcanvas', ex(/^@nav-default/)),
      },
      { name: 'Mobile menu button', vars: inGroup('Menu', ex(/toggle/)) },
    ],
  },
  {
    section: 'Lines & Labels',
    subs: [
      { name: 'Lines', vars: inGroup('Lines and labels', ex(/^@tm-line/)) },
      { name: 'Header and footer lines', vars: inGroup('Header and footer lines') },
      { name: 'Labels', vars: [...inGroup('Lines and labels', ex(/^@tm-label/)), ...only('label-border-radius')] },
    ],
  },
  {
    section: 'Other Element Styles',
    subs: [
      { name: 'Progress bar', vars: inGroup('Progress bar') },
      { name: 'Forms', vars: only('form-border-radius') },
      { name: 'Badges', vars: only('badge-border-radius') },
      { name: 'Modals', vars: only('modal-border-radius') },
      { name: 'Images', vars: only('border-rounded-border-radius') },
      {
        name: 'Hotspot pop-ups',
        note: 'Only used when a pop-up has "Show pop-up border" on.',
        vars: inGroup('Hotspot pop-ups'),
      },
    ],
  },
];

// Helper classes UIkit itself doesn't ship (builder-owned tm-* utilities) + a skip link for keyboard users.
const PAGE_DEFAULTS = `
@page-background: #1b1d22;
@page-muted-background: #23262d;
// Hover colors follow their base color unless you set them: light colors get darker, dark colors lighter (links);
// on a dark page everything gets lighter (colors with transparency become fully opaque).
@global-link-hover-color: if((lightness(@global-link-color) > 50%), darken(@global-link-color, 10%), lighten(@global-link-color, 10%));
@inverse-base-link-hover-color: if((alpha(@inverse-base-link-color) < 1), fade(@inverse-base-link-color, 100%), lighten(@inverse-base-link-color, 12%));
@inverse-navbar-nav-item-hover-color: if((alpha(@inverse-navbar-nav-item-color) < 1), fade(@inverse-navbar-nav-item-color, 100%), lighten(@inverse-navbar-nav-item-color, 12%));
@inverse-subnav-item-hover-color: if((alpha(@inverse-subnav-item-color) < 1), fade(@inverse-subnav-item-color, 100%), lighten(@inverse-subnav-item-color, 12%));
// Color roles: Primary and Secondary each give buttons (and Looks) a hover, pressed and text color. Unset, they are what UIkit
// always used (5% and 10% darker, white text); set one under Theme and every button and Look in that role follows.
@role-primary-hover: darken(@button-primary-background, 5%);
@role-primary-active: darken(@button-primary-background, 10%);
@role-primary-text: @global-inverse-color;
@role-secondary-hover: darken(@button-secondary-background, 5%);
@role-secondary-active: darken(@button-secondary-background, 10%);
@role-secondary-text: @global-inverse-color;
@role-primary-dark: @inverse-global-primary-background;
@role-primary-dark-hover: darken(@inverse-button-primary-background, 5%);
@role-primary-dark-active: darken(@inverse-button-primary-background, 10%);
@role-primary-dark-text: auto;
@role-secondary-dark: @inverse-global-primary-background;
@role-secondary-dark-hover: darken(@inverse-button-secondary-background, 5%);
@role-secondary-dark-active: darken(@inverse-button-secondary-background, 10%);
@role-secondary-dark-text: auto;
@inverse-button-primary-background: @role-primary-dark;
@inverse-button-primary-hover-background: @role-primary-dark-hover;
@inverse-button-primary-active-background: @role-primary-dark-active;
@role-primary-dark-on: if((@role-primary-dark-text = auto), @inverse-global-inverse-color, @role-primary-dark-text);
@inverse-button-primary-color: @role-primary-dark-on;
@inverse-button-primary-hover-color: @role-primary-dark-on;
@inverse-button-primary-active-color: @role-primary-dark-on;
@inverse-button-secondary-background: @role-secondary-dark;
@inverse-button-secondary-hover-background: @role-secondary-dark-hover;
@inverse-button-secondary-active-background: @role-secondary-dark-active;
@role-secondary-dark-on: if((@role-secondary-dark-text = auto), @inverse-global-inverse-color, @role-secondary-dark-text);
@inverse-button-secondary-color: @role-secondary-dark-on;
@inverse-button-secondary-hover-color: @role-secondary-dark-on;
@inverse-button-secondary-active-color: @role-secondary-dark-on;
@button-primary-hover-background: @role-primary-hover;
@button-primary-active-background: @role-primary-active;
@button-primary-color: @role-primary-text;
@button-primary-hover-color: @role-primary-text;
@button-primary-active-color: @role-primary-text;
@button-secondary-hover-background: @role-secondary-hover;
@button-secondary-active-background: @role-secondary-active;
@button-secondary-color: @role-secondary-text;
@button-secondary-hover-color: @role-secondary-text;
@button-secondary-active-color: @role-secondary-text;
@badge-color: @role-primary-text;
@label-color: @role-primary-text;
@card-badge-color: @role-primary-text;
@subnav-pill-item-active-color: @role-primary-text;
@form-radio-checked-icon-color: @role-primary-text;
@inverse-badge-background: @role-primary-dark;
@inverse-label-background: @role-primary-dark;
@inverse-card-badge-background: @role-primary-dark;
@inverse-subnav-pill-item-active-background: @role-primary-dark;
@inverse-form-radio-checked-background: @role-primary-dark;
@inverse-badge-color: @role-primary-dark-on;
@inverse-label-color: @role-primary-dark-on;
@inverse-card-badge-color: @role-primary-dark-on;
@inverse-subnav-pill-item-active-color: @role-primary-dark-on;
@inverse-form-radio-checked-icon-color: @role-primary-dark-on;
// Muted text and light-on-dark muted text are darker/stronger than UIkit's defaults so they pass WCAG AA contrast.
@global-muted-color: #666;
@inverse-global-color: rgba(255,255,255,.9);
@inverse-global-muted-color: rgba(255,255,255,.85);
@tm-nav-weight: normal;
@tm-nav-spacing: normal;
@tm-button-weight: normal;
@tm-button-spacing: normal;
@tm-heading-spacing: normal;
@tm-nav-line-width: 0px;
@tm-hs-border-light: #d0d0d6;
@tm-hs-border-dark: #4a4a50;
@tm-hs-border-width: 1px;
@tm-nav-line-offset: 8px;
@tm-nav-line-color: currentColor;
@tm-header-line-width: 0px;
@tm-header-line-color: @global-border;
@tm-footer-line-width: 0px;
@tm-footer-line-color: @global-border;
@tm-line-color: @global-border;
@tm-line-width: 1px;
@tm-line-thick-width: 2px;
@tm-line-space: 24px;
@tm-label-font-family: @base-heading-font-family;
@tm-label-size: 0.8rem;
@tm-label-weight: 500;
@tm-label-spacing: 0.2em;
@tm-label-transform: uppercase;
@button-border-radius: 0;
@subnav-pill-item-padding-vertical: 7px;
@subnav-pill-item-padding-horizontal: 16px;
@subnav-pill-item-border-radius: @button-border-radius;
@button-primary-border: transparent;
@button-primary-hover-border: transparent;
@button-secondary-border: transparent;
@button-secondary-hover-border: transparent;
@tm-btn-default-border-width: @button-border-width;
@tm-btn-default-hover-border-width: @tm-btn-default-border-width;
@tm-inv-btn-default-border: @inverse-global-color;
@tm-inv-btn-default-border-width: @tm-btn-default-border-width;
@tm-inv-btn-default-hover-border: @inverse-global-emphasis-color;
@tm-inv-btn-default-hover-border-width: @tm-inv-btn-default-border-width;
@tm-btn-primary-border-width: @button-border-width;
@tm-btn-primary-hover-border-width: @tm-btn-primary-border-width;
@tm-inv-btn-primary-border: @button-primary-border;
@tm-inv-btn-primary-border-width: @tm-btn-primary-border-width;
@tm-inv-btn-primary-hover-border: @button-primary-hover-border;
@tm-inv-btn-primary-hover-border-width: @tm-inv-btn-primary-border-width;
@tm-btn-secondary-border-width: @button-border-width;
@tm-btn-secondary-hover-border-width: @tm-btn-secondary-border-width;
@tm-inv-btn-secondary-border: @button-secondary-border;
@tm-inv-btn-secondary-border-width: @tm-btn-secondary-border-width;
@tm-inv-btn-secondary-hover-border: @button-secondary-hover-border;
@tm-inv-btn-secondary-hover-border-width: @tm-inv-btn-secondary-border-width;
@card-border-radius: 0;
@form-border-radius: 0;
@label-border-radius: 2px;
@badge-border-radius: 500px;
@dropdown-border-radius: 0;
@modal-border-radius: 0;
`;

const SITE_LESS = `
[data-dl] { scroll-margin-top: 80px; }
.tm-pill-plus { display: inline-flex; align-items: center; gap: 14px; padding: 6px 6px 6px 22px; border: 0; border-radius: 999px; background: fade(@global-emphasis-color, 9%); color: @global-emphasis-color; font: inherit; font-weight: 500; cursor: pointer; transition: background .2s; }
.tm-pill-plus:hover { background: fade(@global-emphasis-color, 15%); }
.tm-pill-plus-icon { display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 50%; background: @global-primary-background; color: #fff; }
.uk-light .tm-pill-plus, .uk-section-primary:not(.uk-preserve-color) .tm-pill-plus, .uk-section-secondary:not(.uk-preserve-color) .tm-pill-plus { background: fade(#fff, 16%); color: #fff; }
.tm-modal-large { width: 900px; max-width: 100%; }
.tm-modal-panel.tm-modal-panel { border-radius: 28px; overflow: clip; }
.tm-modal-dark { background: #101010; color: #f5f5f7; }
.tm-modal-flush { padding: 0; }
.tm-modal-pin { position: sticky; top: 0; z-index: 3; height: 0; text-align: right; }
.tm-modal-x { position: relative; top: 14px; right: 14px; display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; padding: 0; border: 0; border-radius: 50%; background: fade(#3a3a3c, 90%); color: #fff; box-shadow: 0 0 0 1px fade(#fff, 28%); cursor: pointer; transition: background .2s; }
.tm-modal-x:hover { background: #1d1d1f; }
.tm-modal-x-large { width: 56px; height: 56px; top: 18px; right: 18px; }
.tm-modal-x-large svg { width: 20px; height: 20px; }
.tm-hide-phone { @media (max-width: (@breakpoint-small - 1)) { display: none !important; } }
.tm-hide-tablet-portrait { @media (min-width: @breakpoint-small) and (max-width: (@breakpoint-medium - 1)) { display: none !important; } }
.tm-hide-tablet-landscape { @media (min-width: @breakpoint-medium) and (max-width: (@breakpoint-large - 1)) { display: none !important; } }
.tm-hide-desktop { @media (min-width: @breakpoint-large) { display: none !important; } }
.tm-hs { position: relative; display: block; --hs-dot: 36px; --hs-max: 320px; }
.tm-hs > img { display: block; width: 100%; height: auto; }
.tm-hs-dot { position: absolute; z-index: 1; transform: translate(-50%, -50%); width: var(--hs-dot); height: var(--hs-dot); padding: 0; border: 0; border-radius: 50%; display: flex; align-items: center; justify-content: center; cursor: pointer; box-shadow: 0 0 0 3px #fff, 0 2px 10px rgba(0,0,0,.4); transition: transform .15s ease; }
.tm-hsm-accent .tm-hs-dot { background: @global-primary-background; color: #fff; }
.tm-hsm-secondary .tm-hs-dot { background: @global-secondary-background; color: #fff; }
.tm-hsm-light .tm-hs-dot { background: #fff; color: #14171c; box-shadow: 0 0 0 3px #14171c33, 0 2px 10px rgba(0,0,0,.4); }
.tm-hsm-dark .tm-hs-dot { background: #14171c; color: #fff; }
.tm-hs-dot:hover { transform: translate(-50%, -50%) scale(1.1); }
.tm-hs-dot:focus-visible { outline: none; box-shadow: 0 0 0 3px #fff, 0 0 0 6px #14171c; }
.tm-hs-dot svg { width: 46%; height: 46%; transition: transform .2s ease; }
.tm-hs-dot[aria-expanded="true"] svg { transform: rotate(45deg); }
@media (prefers-reduced-motion: reduce) { .tm-hs-dot, .tm-hs-dot svg { transition: none; } }
.tm-hs-pop.uk-drop { width: max-content; max-width: min(var(--hs-max, 320px), calc(100vw - 32px)) !important; padding: 0; border-radius: 12px; font-size: 15px; line-height: 1.5; text-align: left; box-shadow: 0 12px 32px rgba(0,0,0,.3); }
.tm-hs-txt { padding: 14px 16px; }
.tm-hs-light { background: #fff; }
.tm-hs-dark { background: #1d1d1f; }
.tm-hs-light, .tm-hs-light * { color: #1b1b1d !important; }
.tm-hs-dark, .tm-hs-dark * { color: #f5f5f7 !important; }
// The border is a ring just inside the pop-up's edge (not on the edge itself), so a white border on a dark pop-up still shows when the page behind it is white.
.tm-hs-bordered.tm-hs-light { box-shadow: inset 0 0 0 @tm-hs-border-width @tm-hs-border-light, 0 12px 32px rgba(0,0,0,.3); }
.tm-hs-bordered.tm-hs-dark { box-shadow: inset 0 0 0 @tm-hs-border-width @tm-hs-border-dark, 0 12px 32px rgba(0,0,0,.3); }
.tm-hs-pop a { text-decoration: underline !important; }
.tm-hs-pop p, .tm-hs-pop ul, .tm-hs-pop ol { margin: 0 0 .6em; }
.tm-hs-pop .tm-hs-txt > :last-child { margin-bottom: 0; }
.tm-hs-title { display: block; margin: 0 0 4px; font-size: 16px; font-weight: 600; }
.tm-hs-pop.tm-hs-img.uk-drop { width: auto; max-width: none; background: transparent; box-shadow: none; border-radius: 0; }
.tm-hs-img img { display: block; width: min(var(--hs-w, 240px), calc(100vw - 48px)); max-width: none; height: auto; border-radius: 12px; box-shadow: 0 12px 32px rgba(0,0,0,.35); }
.tm-hs-circle img { aspect-ratio: 1; object-fit: cover; border-radius: 50%; box-shadow: 0 0 0 4px #fff, 0 12px 32px rgba(0,0,0,.35); }
.tm-hs-empty { margin: 0; padding: 10px 14px; border-radius: 8px; background: #fff; color: #1b1b1d; }
.tm-hsm-accent { --hs-hue: @global-primary-background; --hs-on: #fff; }
.tm-hsm-secondary { --hs-hue: @global-secondary-background; --hs-on: #fff; }
.tm-hsm-light { --hs-hue: #fff; --hs-on: #14171c; }
.tm-hsm-dark { --hs-hue: #14171c; --hs-on: #fff; }
.tm-hs-hue { --hs-on: #111; }
.tm-hs-dot.tm-hs-hue { background: var(--hs-hue); color: #111; }
.tm-hs-dot span { font: 700 ~"calc(var(--hs-dot) * .42)"/1 @global-font-family; }
.tm-hs-glow .tm-hs-dot { box-shadow: 0 0 0 6px ~"color-mix(in srgb, var(--hs-hue) 28%, transparent)", 0 6px 18px rgba(0,0,0,.45); }
.tm-hs-glow .tm-hs-dot[aria-expanded="true"] { background: ~"color-mix(in srgb, var(--hs-hue) 30%, #fff)"; color: #111; }
.tm-hs-glow .tm-hs-dot:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.tm-hs-pop.tm-hs-card.uk-drop { width: ~"min(var(--hs-max, 320px), calc(100vw - 32px))"; padding: 16px 18px 14px; border-radius: 16px; border: 1px solid ~"color-mix(in srgb, var(--hs-hue) 45%, transparent)"; box-shadow: 0 20px 50px rgba(0,0,0,.45); }
.tm-hs-top { display: flex; align-items: center; justify-content: space-between; }
.tm-hs-card .tm-hs-num { display: flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 50%; background: var(--hs-hue); color: var(--hs-on) !important; font-size: 13px; font-weight: 700; }
.tm-hs-x, .tm-hs-step { border: 0; background: none; padding: 0; border-radius: 8px; cursor: pointer; display: flex; align-items: center; justify-content: center; opacity: .7; }
.tm-hs-x { width: 32px; height: 32px; margin-right: -8px; }
.tm-hs-step { width: 40px; height: 36px; font-size: 18px; }
.tm-hs-x:hover, .tm-hs-step:hover { opacity: 1; background: rgba(128,128,128,.16); }
.tm-hs-x:focus-visible, .tm-hs-step:focus-visible { opacity: 1; outline: 2px solid var(--hs-hue); }
.tm-hs-card .tm-hs-txt { padding: 10px 0 0; }
.tm-hs-card .tm-hs-txt img { display: block; width: 100%; height: auto; border-radius: 8px; }
.tm-hs-card .tm-hs-title { font-size: 18px; margin-bottom: 6px; line-height: 1.3; }
.tm-hs-card .tm-hs-title ~ * { opacity: .75; }
.tm-hs-nav { display: flex; align-items: center; justify-content: space-between; margin-top: 14px; padding-top: 8px; border-top: 1px solid rgba(128,128,128,.25); font-size: 13px; }
.tm-hs-nav span { opacity: .65; }
.tm-hs-progress { display: block; height: 3px; margin-top: 8px; border-radius: 3px; background: var(--hs-hue); }
@media (max-width: 639px) {
  .tm-hs-glow .tm-hs-dot { width: ~"calc(var(--hs-dot) * .72)"; height: ~"calc(var(--hs-dot) * .72)"; box-shadow: 0 0 0 4px ~"color-mix(in srgb, var(--hs-hue) 28%, transparent)", 0 4px 10px rgba(0,0,0,.45); }
  .tm-hs-glow .tm-hs-dot span { font-size: ~"calc(var(--hs-dot) * .34)"; }
}
.tm-corner-small.tm-corner-small { border-radius: 8px; overflow: hidden; }
.tm-corner-large.tm-corner-large { border-radius: 24px; overflow: hidden; }
.tm-corner-xlarge.tm-corner-xlarge { border-radius: 44px; overflow: hidden; }
.tm-corner-pill.tm-corner-pill { border-radius: 999px; overflow: hidden; }
.tm-vid { position: relative; width: 100%; background: #111; overflow: hidden; }
.tm-vid-btn { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #e62117; }
.tm-vid-pic { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.tm-vid-play { position: relative; display: block; transition: transform .15s ease; }
.tm-vid-btn:hover .tm-vid-play, .tm-vid-btn:focus-visible .tm-vid-play { transform: scale(1.1); }
.tm-vid-btn:focus-visible { outline: 3px solid #fff; outline-offset: -6px; box-shadow: inset 0 0 0 6px #1e87f0; }
.tm-vid-frame { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
@media (prefers-reduced-motion: reduce) { .tm-vid-play { transition: none; } }
.tm-pause { position: absolute; top: 10px; right: 10px; z-index: 5; width: 34px; height: 34px; padding: 0; border: 0; border-radius: 50%; background: rgba(0,0,0,.6); color: #fff; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
.tm-pause svg { fill: currentColor; } .tm-pause:hover { background: rgba(0,0,0,.8); } .tm-pause:focus-visible { outline: 2px solid #fff; outline-offset: 2px; box-shadow: 0 0 0 4px #1e87f0; }
.tm-skip { position: absolute; left: -9999px; top: 0; z-index: 1100; }
.tm-skip:focus { left: 8px; top: 8px; padding: 8px 14px; background: #fff; outline: 2px solid #1e87f0; }
// Always dark text on the white box, even on a dark (light-text) page or while hovered. The inverse link colors must not apply here.
.tm-skip:focus, .tm-skip:focus:hover, .tm-skip:focus:visited, a.tm-skip:focus { color: #000 !important; text-decoration: underline; }
.tm-header { position: relative; z-index: 980; border-bottom: @tm-header-line-width solid @tm-header-line-color; }
// Dropdowns and the mobile menu only get their hidden styles once UIkit's script starts. Until then they would show open in
// the page and then close suddenly. With scripts turned off, a <noscript> style (render.mjs) shows them again.
.uk-navbar-dropdown:not(.uk-drop), [uk-dropdown]:not(.uk-drop), [uk-drop]:not(.uk-drop), [uk-offcanvas]:not(.uk-offcanvas) { display: none; }
.tm-line { border-top: @tm-line-width solid @tm-line-color; padding-top: @tm-line-space; padding-bottom: @tm-line-space; }
.tm-line-thick { border-top-width: @tm-line-thick-width; }
.tm-indent-1 { margin-left: calc(var(--tm-indent, 2em) * 1); }
.tm-indent-2 { margin-left: calc(var(--tm-indent, 2em) * 2); }
.tm-indent-3 { margin-left: calc(var(--tm-indent, 2em) * 3); }
.tm-indent-4 { margin-left: calc(var(--tm-indent, 2em) * 4); }
.tm-indent-5 { margin-left: calc(var(--tm-indent, 2em) * 5); }
.tm-indent-6 { margin-left: calc(var(--tm-indent, 2em) * 6); }
.tm-label { font-family: @tm-label-font-family; font-size: @tm-label-size; font-weight: @tm-label-weight; letter-spacing: @tm-label-spacing; text-transform: @tm-label-transform; }
.tm-footer { border-top: @tm-footer-line-width solid @tm-footer-line-color; }
.tm-height-expand { min-height: 100vh; }
.tm-box-decoration-default, .tm-box-decoration-primary, .tm-box-decoration-secondary { position: relative; }
.tm-box-decoration-default::before, .tm-box-decoration-primary::before, .tm-box-decoration-secondary::before { content: ""; position: absolute; top: 20px; right: -20px; bottom: -20px; left: 20px; z-index: -1; }
.tm-box-decoration-default::before { background: @global-muted-background; }
.tm-box-decoration-primary::before { background: @global-primary-background; }
.tm-box-decoration-secondary::before { background: @global-secondary-background; }
.tm-rotate-180 { transform: rotate(180deg); }

// Builder utilities (prefix tm-). Used by builder options such as Image → Frame.
.tm-frame { border: 1px solid @global-border; border-radius: 10px; overflow: hidden; background: @global-muted-background; box-shadow: 0 24px 60px rgba(0,0,0,.35); }
.tm-panel-link { position: relative; }
.tm-stretched::after { content: ''; position: absolute; inset: 0; z-index: 1; }
.tm-panel-link:hover .tm-stretched { color: @global-link-hover-color; }
.tm-panel-link .tm-stretched:focus-visible { outline: none; }
.tm-panel-link .tm-stretched:focus-visible::after { outline: 2px solid @global-link-color; outline-offset: 2px; }
.tm-panel-hover:hover .tm-stretched { text-decoration: underline; }
.tm-hover-img { position: relative; display: inline-block; max-width: 100%; }
.tm-hover-img-block { display: block; }
.tm-hover-img-b { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity .3s ease; }
.tm-panel-link:hover .tm-hover-img-b, .tm-hover-img:hover .tm-hover-img-b { opacity: 1; }
@media (prefers-reduced-motion: reduce) { .tm-hover-img-b { transition: none; } }
.tm-hp { position: absolute; left: -10000px; width: 1px; height: 1px; overflow: hidden; }
.tm-credit-wrap { position: relative; display: inline-block; max-width: 100%; vertical-align: top; }
.tm-credit-block { display: block; }
.tm-credit-corner { position: absolute; right: 0; bottom: 0; max-width: 100%; box-sizing: border-box; padding: 3px 8px; background: rgba(0,0,0,.72); color: #fff; font-size: .8125rem; line-height: 1.4; border-top-left-radius: 4px; }
.tm-credit-corner a, .tm-credit-corner a:hover { color: #fff; text-decoration: underline; }
.tm-frame img, .tm-frame video { display: block; width: 100%; height: auto; }
.tm-frame.uk-border-rounded { border-radius: 5px; }
.tm-frame.uk-border-pill { border-radius: 500px; }
.tm-frame.uk-border-circle { border-radius: 50%; }
.uk-light .tm-frame { border-color: @inverse-global-border; background: @page-muted-background; box-shadow: 0 24px 60px rgba(0,0,0,.45); }

.uk-section-navbar { background-color: @navbar-background; }
// Links inside running text are underlined, so they don't rely on color alone (WCAG 1.4.1).
.tm-main p a:not([class]), .tm-main li a:not([class]), .tm-main td a:not([class]), footer p a:not([class]) { text-decoration: underline; text-underline-offset: 2px; }
// Font weight of the top menu links (UIkit has no variable for it).
.uk-navbar-nav > li > a { font-weight: @tm-nav-weight; letter-spacing: @tm-nav-spacing; }
.uk-button { font-weight: @tm-button-weight; letter-spacing: @tm-button-spacing; }
h1, h2, h3, h4, h5, h6, .uk-h1, .uk-h2, .uk-h3, .uk-h4, .uk-h5, .uk-h6 { letter-spacing: @tm-heading-spacing; }
// Underline on the active menu item: thickness, distance from the text and color come from the Style panel (off at 0).
& when (@tm-nav-line-width > 0) {
  .uk-navbar-nav > li.uk-active > a { text-decoration: underline; text-decoration-thickness: @tm-nav-line-width; text-underline-offset: @tm-nav-line-offset; text-decoration-color: @tm-nav-line-color; }
}
.tm-border-top { border-top: 1px solid @global-border; }
.tm-btn-custom { border-width: 1px; border-style: solid; }
.tm-btn-custom:hover, .tm-btn-custom:focus { filter: brightness(.92); }
.uk-light .tm-border-top { border-top-color: @inverse-global-border; }

.tm-placeholder { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 24px; color: @global-muted-color;
  background: repeating-linear-gradient(45deg, rgba(128,128,128,.07) 0 14px, transparent 14px 28px), @global-muted-background; }
.tm-placeholder strong { color: @global-emphasis-color; font-size: 1.1rem; }
.tm-placeholder small { margin-top: 6px; }
.uk-light .tm-placeholder { color: @inverse-global-muted-color; background: repeating-linear-gradient(45deg, rgba(255,255,255,.03) 0 14px, transparent 14px 28px), @page-muted-background; }
.uk-light .tm-placeholder strong { color: @inverse-global-emphasis-color; }
.tm-ratio-16-9 { aspect-ratio: 16 / 9; } .tm-ratio-4-3 { aspect-ratio: 4 / 3; } .tm-ratio-3-2 { aspect-ratio: 3 / 2; } .tm-ratio-1-1 { aspect-ratio: 1 / 1; } .tm-ratio-app { aspect-ratio: 2000 / 1097; }

// A pill follows the site's corner setting (Corner radius under Buttons), unless Pill corners is set.
.uk-subnav-pill > * > :first-child { border-radius: @subnav-pill-item-border-radius; }
@selector-active-color: @global-primary-background;
.tm-nav-selector > li > a { display: block; padding: 14px 16px; border-left: 3px solid transparent; color: @global-muted-color; font-size: 1.05rem; }
.tm-nav-selector > li > a:hover { color: @global-emphasis-color; text-decoration: none; }
.tm-nav-selector > li > a:hover > span:first-child { text-decoration: underline; } // the headline only, not the description
.tm-nav-selector > li.uk-active > a { color: @selector-active-color; background: fade(@global-emphasis-color, 5%); }
// Sizes only, so the title keeps the list's link and active colors
.tm-nav-selector .tm-sel-title-meta { font-size: @text-meta-font-size; }
.tm-nav-selector .tm-sel-title-small { font-size: @text-small-font-size; }
.tm-nav-selector .tm-sel-title-large { font-size: @text-large-font-size; }
.tm-nav-selector .tm-sel-title-lead { font-size: @text-lead-font-size; }
.tm-nav-selector .tm-sel-caps { text-transform: uppercase; }
.uk-light .tm-nav-selector > li > a { color: @inverse-global-muted-color; }
.uk-light .tm-nav-selector > li > a:hover { color: @inverse-global-emphasis-color; }
.uk-light .tm-nav-selector > li.uk-active > a { color: @selector-active-color; background: fade(#fff, 5%); }
.tm-col-stretch { align-self: stretch; }
.tm-list-h { display: flex; flex-wrap: wrap; align-items: center; column-gap: 1.5rem; row-gap: 0.5rem; }
.tm-list-h > :nth-child(n+2) { margin-top: 0; }
.tm-list-h > li { display: flex; align-items: center; }
.tm-list-sep-bullet, .tm-list-sep-pipe { column-gap: 0; }
.tm-list-sep-bullet > li + li::before { content: "•" / ""; margin: 0 0.75rem; }
.tm-list-sep-pipe > li + li::before { content: "|" / ""; margin: 0 0.75rem; }
.tm-process { --tm-gap: 64px; display: flex; gap: var(--tm-gap); padding: 0; list-style: none; }
.tm-process > li { position: relative; display: flex; flex: 1 1 0; flex-direction: column; min-width: 0; margin: 0; }
.tm-process-body { text-align: center; }
.tm-process-body > * + * { margin-top: 10px; }
.tm-process-title { margin-bottom: 0; font-size: 1.15rem; line-height: 1.35; }
.tm-process-small { --tm-gap: 40px; --tm-scale: .65; }
.tm-process-large { --tm-gap: 96px; --tm-scale: 1.5; }
.tm-process-simple > li > .tm-process-body { margin: auto 0; }
.tm-process-simple.tm-process-top > li > .tm-process-body { margin: 0; }
.tm-process-sep { position: absolute; top: 0; bottom: 0; left: 100%; width: var(--tm-gap); display: flex; align-items: center; justify-content: center; color: @global-primary-background; }
.tm-process-top .tm-process-sep { bottom: auto; }
.tm-process-sep svg { transform: scale(var(--tm-scale, 1)); }
.tm-process-sep-text .tm-process-sep { color: @global-emphasis-color; }
.tm-process-sep-muted .tm-process-sep { color: @global-muted-color; }
.uk-light .tm-process-sep-text .tm-process-sep { color: @inverse-global-emphasis-color; }
.uk-light .tm-process-sep-muted .tm-process-sep { color: @inverse-global-muted-color; }
.tm-process-say { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.tm-process-chevron { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); grid-template-rows: auto auto auto; gap: 14px 0; padding-right: 14px; }
.tm-process-chevron > li { display: grid; grid-row: span 3; grid-template-rows: subgrid; }
.tm-process-shape { grid-row: 2; display: flex; align-items: center; justify-content: center; min-height: 70px; margin-right: -14px; padding: 0 22px; background-color: @global-primary-background; background-image: ~"linear-gradient(rgb(0 0 0 / var(--tm-shade, 0)), rgb(0 0 0 / var(--tm-shade, 0)))"; color: @button-primary-color; font-size: 1.4rem; font-weight: 600; clip-path: polygon(0 0, ~"calc(100% - 22px)" 0, 100% 50%, ~"calc(100% - 22px)" 100%, 0 100%, 22px 50%); }
.tm-process-chevron > li:first-child .tm-process-shape { clip-path: polygon(0 0, ~"calc(100% - 22px)" 0, 100% 50%, ~"calc(100% - 22px)" 100%, 0 100%); }
.tm-process-shape.tm-process-tone2 { background-color: @global-secondary-background; color: #fff; }
.tm-process-shape.tm-process-tone3 { background-color: @global-success-background; color: #fff; }
.tm-process-shape.tm-process-tone4 { background-color: @global-warning-background; color: #fff; }
.tm-process-shape.tm-process-tone5 { background-color: @global-danger-background; color: #fff; }
.tm-process-chevron .tm-process-body { grid-row: 3; padding: 0 10px; }
.tm-process-chevron .tm-process-up .tm-process-body { grid-row: 1; align-self: end; }
.tm-process-stacked() {
  &.tm-process-simple { flex-direction: column; gap: 0; }
  &.tm-process-simple > li { flex: none; }
  &.tm-process-simple .tm-process-sep { position: static; width: auto; height: var(--tm-gap); }
  &.tm-process-simple .tm-process-turn svg { transform: rotate(90deg) scale(var(--tm-scale, 1)); }
  &.tm-process-chevron { display: flex; flex-direction: column; gap: 0; padding: 0 0 14px; }
  &.tm-process-chevron > li { flex: none; grid-row: auto; grid-template-columns: 76px minmax(0, 1fr); grid-template-rows: auto; column-gap: 18px; }
  &.tm-process-chevron .tm-process-shape { grid-area: ~"1 / 1"; min-height: 92px; margin: 0 0 -14px; padding: 14px 0; clip-path: polygon(0 0, 50% 18px, 100% 0, 100% ~"calc(100% - 18px)", 50% 100%, 0 ~"calc(100% - 18px)"); }
  &.tm-process-chevron > li:first-child .tm-process-shape { clip-path: polygon(0 0, 100% 0, 100% ~"calc(100% - 18px)", 50% 100%, 0 ~"calc(100% - 18px)"); }
  &.tm-process-chevron .tm-process-body { grid-area: ~"1 / 2"; align-self: center; padding: 10px 0; text-align: left; }
}
@media (max-width: 639px) { .tm-process-stack-s { .tm-process-stacked(); } }
@media (max-width: 959px) { .tm-process-stack-m { .tm-process-stacked(); } }
@media (max-width: 1199px) { .tm-process-stack-l { .tm-process-stacked(); } }
.tm-sw-select { position: relative; }
.tm-sw-select select { -webkit-appearance: none; appearance: none; padding-right: 40px; background-image: none; cursor: pointer; text-overflow: ellipsis; }
.tm-sw-select .tm-sw-caret { position: absolute; top: 0; right: 0; bottom: 0; width: 40px; display: flex; align-items: center; justify-content: center; pointer-events: none; color: @global-emphasis-color; }
.uk-light .tm-sw-select .tm-sw-caret { color: @inverse-global-emphasis-color; }
.tm-nav-note { display: block; font-size: .85rem; color: @global-muted-color; margin-top: 2px; }
.uk-light .tm-nav-note { color: @inverse-global-muted-color; }
.tm-nav-note.tm-sel-note-meta { font-size: @text-meta-font-size; }
.tm-nav-note.tm-sel-note-small { font-size: @text-small-font-size; }
.tm-nav-note.tm-sel-note-large { font-size: @text-large-font-size; line-height: 1.5; }
.tm-nav-note.tm-sel-note-lead { font-size: @text-lead-font-size; line-height: 1.4; }
// Switcher at one height: all items share one cell, so the tallest one sets the size
.uk-switcher.tm-sw-even { display: grid; grid-template-columns: minmax(0, 1fr); }
.uk-switcher.tm-sw-even > * { grid-area: 1 / 1; min-width: 0; }
.uk-switcher.tm-sw-even > :not(.uk-active) { display: block; visibility: hidden; }

.tm-logo-32 img { height: 32px; width: auto; } .tm-logo-40 img { height: 40px; width: auto; } .tm-logo-48 img { height: 48px; width: auto; }
.tm-logo-56 img { height: 56px; width: auto; } .tm-logo-64 img { height: 64px; width: auto; } .tm-logo-80 img { height: 80px; width: auto; }
@media (max-width: 959px) { .tm-logo-48 img { height: 34px; } .tm-logo-56 img { height: 40px; } .tm-logo-64 img { height: 44px; } .tm-logo-80 img { height: 56px; } }
.uk-button { border-radius: @button-border-radius; }
.uk-button-primary { border-color: @button-primary-border; }
.uk-button-primary:hover, .uk-button-primary:focus { border-color: @button-primary-hover-border; }
.uk-button-secondary { border-color: @button-secondary-border; }
.uk-button-secondary:hover, .uk-button-secondary:focus { border-color: @button-secondary-hover-border; }
// A button's own border thickness. Padding and line height give the difference back, so it never changes size on hover.
.tm-btn-bw(@w) {
  border-style: solid;
  border-width: @w;
  line-height: @button-line-height + (@button-border-width * 2) - (@w * 2);
  padding-left: @button-padding-horizontal + @button-border-width - @w;
  padding-right: @button-padding-horizontal + @button-border-width - @w;
  &.uk-button-small { line-height: @button-small-line-height + (@button-border-width * 2) - (@w * 2); padding-left: @button-small-padding-horizontal + @button-border-width - @w; padding-right: @button-small-padding-horizontal + @button-border-width - @w; }
  &.uk-button-large { line-height: @button-large-line-height + (@button-border-width * 2) - (@w * 2); padding-left: @button-large-padding-horizontal + @button-border-width - @w; padding-right: @button-large-padding-horizontal + @button-border-width - @w; }
}
.uk-button-default when not (@tm-btn-default-border-width = @button-border-width) { .tm-btn-bw(@tm-btn-default-border-width); }
.uk-button-default:hover when not (@tm-btn-default-hover-border-width = @tm-btn-default-border-width) { .tm-btn-bw(@tm-btn-default-hover-border-width); }
.uk-button-primary when not (@tm-btn-primary-border-width = @button-border-width) { .tm-btn-bw(@tm-btn-primary-border-width); }
.uk-button-primary:hover when not (@tm-btn-primary-hover-border-width = @tm-btn-primary-border-width) { .tm-btn-bw(@tm-btn-primary-hover-border-width); }
.uk-button-secondary when not (@tm-btn-secondary-border-width = @button-border-width) { .tm-btn-bw(@tm-btn-secondary-border-width); }
.uk-button-secondary:hover when not (@tm-btn-secondary-hover-border-width = @tm-btn-secondary-border-width) { .tm-btn-bw(@tm-btn-secondary-hover-border-width); }
.uk-light, .uk-section-primary:not(.uk-preserve-color), .uk-section-secondary:not(.uk-preserve-color), .uk-card-primary:not(.uk-preserve-color), .uk-card-secondary:not(.uk-preserve-color), .uk-tile-primary:not(.uk-preserve-color), .uk-tile-secondary:not(.uk-preserve-color), .uk-overlay-primary {
  .uk-button-default { border-color: @tm-inv-btn-default-border; }
  .uk-button-default:hover { border-color: @tm-inv-btn-default-hover-border; }
  .uk-button-default when not (@tm-inv-btn-default-border-width = @tm-btn-default-border-width) { .tm-btn-bw(@tm-inv-btn-default-border-width); }
  .uk-button-default:hover when not (@tm-inv-btn-default-hover-border-width = @tm-inv-btn-default-border-width) { .tm-btn-bw(@tm-inv-btn-default-hover-border-width); }
  .uk-button-primary { border-color: @tm-inv-btn-primary-border; }
  .uk-button-primary:hover, .uk-button-primary:focus { border-color: @tm-inv-btn-primary-hover-border; }
  .uk-button-primary when not (@tm-inv-btn-primary-border-width = @tm-btn-primary-border-width) { .tm-btn-bw(@tm-inv-btn-primary-border-width); }
  .uk-button-primary:hover when not (@tm-inv-btn-primary-hover-border-width = @tm-inv-btn-primary-border-width) { .tm-btn-bw(@tm-inv-btn-primary-hover-border-width); }
  .uk-button-secondary { border-color: @tm-inv-btn-secondary-border; }
  .uk-button-secondary:hover, .uk-button-secondary:focus { border-color: @tm-inv-btn-secondary-hover-border; }
  .uk-button-secondary when not (@tm-inv-btn-secondary-border-width = @tm-btn-secondary-border-width) { .tm-btn-bw(@tm-inv-btn-secondary-border-width); }
  .uk-button-secondary:hover when not (@tm-inv-btn-secondary-hover-border-width = @tm-inv-btn-secondary-border-width) { .tm-btn-bw(@tm-inv-btn-secondary-hover-border-width); }
}
.uk-card { border-radius: @card-border-radius; }
.uk-card-media-top, .uk-card-media-top img { border-top-left-radius: @card-border-radius; border-top-right-radius: @card-border-radius; }
.uk-card-media-bottom, .uk-card-media-bottom img { border-bottom-left-radius: @card-border-radius; border-bottom-right-radius: @card-border-radius; }
.uk-input, .uk-select, .uk-textarea { border-radius: @form-border-radius; }
.uk-label { border-radius: @label-border-radius; }
.uk-badge { border-radius: @badge-border-radius; }
.uk-dropdown, .uk-navbar-dropdown { border-radius: @dropdown-border-radius; }
.uk-modal-dialog { border-radius: @modal-border-radius; }
// Table utilities (Table Builder options)
.tm-scroll-small { overflow-x: auto; }
@media (min-width: 960px) { .tm-scroll-small { overflow: visible; } }
.tm-table-frame { border: 1px solid @global-border; border-radius: 8px; }
.uk-light .tm-table-frame { border-color: @inverse-global-border; }
.tm-table-sticky thead { position: sticky; top: var(--tm-sticky-top, 0); z-index: 3; }
.tm-table-sticky thead th { background-color: var(--tm-head-bg, var(--tm-sticky-bg, @global-background)); }
.uk-light .tm-table-sticky thead th { background-color: var(--tm-head-bg, var(--tm-sticky-bg, @page-muted-background)); }
.tm-sticky-col thead > tr:first-child > :first-child { position: sticky; left: 0; }
.tm-sticky-col tbody > tr:not([data-kind]) > :first-child { position: sticky; left: 0; z-index: 2; background-color: var(--tm-col-bg, var(--tm-sticky-bg, @global-background)); }
.uk-light .tm-sticky-col tbody > tr:not([data-kind]) > :first-child { background-color: var(--tm-col-bg, var(--tm-sticky-bg, @page-muted-background)); }
.tm-sticky-col thead > tr:first-child > :first-child { z-index: 4; }
.tm-sticky-col tr[data-kind] > :first-child { position: static; background-color: var(--tm-body-bg, transparent); }
.tm-sticky-bar { padding: 12px 16px; background: var(--tm-bar-bg, var(--tm-sticky-bg, @global-background)); z-index: 5; }
.uk-light .tm-sticky-bar { background: var(--tm-bar-bg, var(--tm-sticky-bg, @page-muted-background)); }
.tm-compact tbody tr:not([data-kind]) > td { background-color: var(--tm-body-bg, transparent); }
.tm-tint-primary { --tm-t: var(--tm-tint-primary, fade(@global-primary-background, 10%)); background-image: linear-gradient(var(--tm-t), var(--tm-t)); }
thead .tm-tint-primary { --tm-t: var(--tm-head-primary, var(--tm-tint-primary, fade(@global-primary-background, 10%))); }
.tm-tint-success { --tm-t: var(--tm-tint-success, fade(@global-success-background, 10%)); background-image: linear-gradient(var(--tm-t), var(--tm-t)); }
thead .tm-tint-success { --tm-t: var(--tm-head-success, var(--tm-tint-success, fade(@global-success-background, 10%))); }
.tm-tint-warning { --tm-t: var(--tm-tint-warning, fade(@global-warning-background, 10%)); background-image: linear-gradient(var(--tm-t), var(--tm-t)); }
thead .tm-tint-warning { --tm-t: var(--tm-head-warning, var(--tm-tint-warning, fade(@global-warning-background, 10%))); }
.tm-tint-danger { --tm-t: var(--tm-tint-danger, fade(@global-danger-background, 10%)); background-image: linear-gradient(var(--tm-t), var(--tm-t)); }
thead .tm-tint-danger { --tm-t: var(--tm-head-danger, var(--tm-tint-danger, fade(@global-danger-background, 10%))); }
// Lines are inset shadows, not borders, so they stay attached to pinned cells.
.tm-edge-left, [class*="tm-accent-"], .tm-table-sticky thead th { box-shadow: var(--tm-edge, 0 0 #0000), var(--tm-acc, 0 0 #0000), var(--tm-rule, 0 0 #0000); }
.tm-table-sticky thead tr:last-child > th, .tm-table-sticky thead th[rowspan] { --tm-rule: inset 0 -1px 0 @global-border; }
.uk-light .tm-table-sticky thead tr:last-child > th, .uk-light .tm-table-sticky thead th[rowspan] { --tm-rule: inset 0 -1px 0 @inverse-global-border; }
.tm-edge-left { --tm-edge: inset 1px 0 0 @global-border; }
.uk-light .tm-edge-left { --tm-edge: inset 1px 0 0 @inverse-global-border; }
.tm-accent-primary { --tm-acc: inset 0 -1px 0 @global-primary-background; }
.tm-accent-success { --tm-acc: inset 0 -1px 0 @global-success-background; }
.tm-accent-warning { --tm-acc: inset 0 -1px 0 @global-warning-background; }
.tm-accent-danger { --tm-acc: inset 0 -1px 0 @global-danger-background; }
// Grid "Show dividers": UIkit only draws lines between rows once a grid is one column wide. These draw them between the rows too.
.tm-grid-lines:not(.uk-grid-stack) > .uk-grid-margin::after { content: ''; position: absolute; right: 0; border-top: @grid-divider-border-width solid @grid-divider-border; }
.tm-grid-lines:not(.uk-grid-stack) > .uk-grid-margin::after { top: -(@grid-gutter-vertical / 2); left: (@grid-gutter-horizontal * 2); }
.tm-grid-lines.uk-grid-small:not(.uk-grid-stack) > .uk-grid-margin::after { top: -(@grid-small-gutter-vertical / 2); left: (@grid-small-gutter-horizontal * 2); }
.tm-grid-lines.uk-grid-medium:not(.uk-grid-stack) > .uk-grid-margin::after { top: -(@grid-medium-gutter-vertical / 2); left: (@grid-medium-gutter-horizontal * 2); }
.tm-grid-lines.uk-grid-large:not(.uk-grid-stack) > .uk-grid-margin::after { top: -(@grid-large-gutter-vertical / 2); left: (@grid-large-gutter-horizontal * 2); }
@media (min-width: @breakpoint-large) {
  .tm-grid-lines:not(.uk-grid-stack) > .uk-grid-margin::after { top: -(@grid-gutter-vertical-l / 2); left: (@grid-gutter-horizontal-l * 2); }
  .tm-grid-lines.uk-grid-small:not(.uk-grid-stack) > .uk-grid-margin::after { top: -(@grid-small-gutter-vertical / 2); left: (@grid-small-gutter-horizontal * 2); }
  .tm-grid-lines.uk-grid-medium:not(.uk-grid-stack) > .uk-grid-margin::after { top: -(@grid-medium-gutter-vertical / 2); left: (@grid-medium-gutter-horizontal * 2); }
  .tm-grid-lines.uk-grid-large:not(.uk-grid-stack) > .uk-grid-margin::after { top: -(@grid-large-gutter-vertical-l / 2); left: (@grid-large-gutter-horizontal-l * 2); }
}
.hook-inverse() { .uk-grid-divider.tm-grid-lines > .uk-grid-margin::after { border-top-color: @inverse-global-border; } }
// Table headings keep the case you type (UIkit's theme uppercases them).
.uk-table th { text-transform: none; }
.uk-table th.tm-display, .tm-display { font-family: @base-heading-font-family; font-weight: @base-heading-font-weight; font-size: 1.7rem; line-height: 1.1; letter-spacing: 1px; text-transform: uppercase; padding-top: 10px; padding-bottom: 10px; }
.uk-table .tm-body { font-family: @global-font-family; font-weight: normal; font-size: .85rem; letter-spacing: 0; text-transform: none; line-height: 1.3; }
// Compact data tables: tight rows, fixed equal columns (first column set by <col>).
.tm-compact { table-layout: fixed; min-width: 900px; }
.tm-compact td, .tm-compact th { padding: 4px 12px; vertical-align: middle; }
.tm-compact thead th { padding: 8px 6px; vertical-align: bottom; font-size: .7rem; line-height: 1.25; }
.tm-compact thead tr:first-child th { font-size: .8rem; vertical-align: middle; }
.tm-compact tbody th { font-size: .9rem; font-weight: 600; color: @global-emphasis-color; line-height: 1.3; }
.uk-light .tm-compact tbody th { color: @inverse-global-emphasis-color; }
.tm-compact td { font-size: .85rem; line-height: 1.1; }
.tm-compact .tm-pair { display: inline-flex; align-items: baseline; gap: 5px; text-align: left; }
.tm-compact .tm-pair > :first-child { flex: none; line-height: 1.2; }
.tm-compact .tm-note { font-size: .72rem; line-height: 1.25; color: @global-muted-color; }
.uk-light .tm-compact .tm-note { color: @inverse-global-muted-color; }
.tm-compact tbody tr[data-kind] > * { background-color: var(--tm-body-bg, transparent); }
.uk-light .tm-compact thead tr.tm-titles th { color: @inverse-global-emphasis-color; }
.tm-compact tr[data-kind=group] th { padding: 10px 12px; }
.tm-compact tr[data-kind=group] th.tm-display { font-size: 1.7rem; }
.uk-light .tm-compact thead th { color: @inverse-global-muted-color; }
.uk-light .tm-compact thead th .uk-text-emphasis { color: @inverse-global-emphasis-color; }
.uk-light .tm-compact tr[data-kind=group] th.tm-display { color: @global-primary-background; }
.uk-light .tm-compact tr[data-kind=group] .tm-body { color: @inverse-global-muted-color; }
.tm-band { background: fade(#000, 22%); }
.uk-light .tm-band { background: fade(#000, 22%); }
// a text block with no bottom margin should not leave its last paragraph's margin behind
.uk-margin-remove > p:last-child { margin-bottom: 0; }
`;

// Dark mode: the whole site is "inverse" (<body class="uk-light">) and these variables make sections,
// cards and the navbar follow the dark page background so everything just works.
const DARK_LESS = `
@base-body-background: @page-background;
@section-default-background: @page-background;
@section-muted-background: @page-muted-background;
@card-default-background: @page-muted-background;
@navbar-background: transparent;
@navbar-dropdown-background: @page-muted-background;
@inverse-global-border: rgba(255,255,255,.2);
@card-default-color: @inverse-global-color;
@card-default-title-color: @inverse-global-emphasis-color;
@card-default-header-color: @inverse-global-emphasis-color;
@card-default-header-border: @inverse-global-border;
@card-default-footer-border: @inverse-global-border;
@card-primary-title-color: @inverse-global-emphasis-color;
@card-secondary-title-color: @inverse-global-emphasis-color;
@tile-default-background: @page-background;
@tile-muted-background: @page-muted-background;
@navbar-dropdown-color: @inverse-global-color;
`;

const fontFaces = (fonts = []) =>
  fonts
    .map((f) => {
      const ext = path.extname(f.file).slice(1).toLowerCase();
      const fmt = { woff2: 'woff2', woff: 'woff', ttf: 'truetype', otf: 'opentype' }[ext] || ext;
      return `@font-face { font-family: "${f.family}"; font-weight: ${f.weight || 400}; font-style: ${f.style || 'normal'}; font-display: swap; src: url("../fonts/${encodeURIComponent(f.file)}") format("${fmt}");${f.range ? ` unicode-range: ${String(f.range).replace(/[;{}]/g, '')};` : ''} }`;
    })
    .join('\n');

// UIkit has per-breakpoint variants of some variables (e.g. @offcanvas-bar-width-s). A Style panel value fills them too unless they are set on their own.
let _defined = null;
function definedVars() {
  if (_defined) return _defined;
  const dir = path.join(ROOT, 'node_modules/uikit/src/less');
  const walk = (d) =>
    fs
      .readdirSync(d, { withFileTypes: true })
      .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.less') ? [path.join(d, e.name)] : []));
  _defined = new Set();
  for (const f of walk(dir)) for (const m of fs.readFileSync(f, 'utf8').matchAll(/^(@[a-z0-9-]+)\s*:/gm)) _defined.add(m[1]);
  return _defined;
}
function responsiveVariants(name) {
  const d = definedVars();
  return ['-s', '-m', '-l', '-xl'].map((x) => name + x).filter((n) => d.has(n));
}

// A border thickness as Less can calculate with it: "3" and "3 px" mean 3px. A word such as "thin" would stop the whole
// theme from compiling, so it is left out and the default applies.
function borderWidth(v) {
  const s = String(v).trim();
  if (/^@[\w-]+$/.test(s)) return s;
  const m = /^(\d*\.?\d+)\s*(px|em|rem)?$/i.exec(s);
  return m ? `${m[1]}${m[2] || 'px'}` : '';
}

function themeOverrides(theme = {}) {
  const set = Object.entries(theme)
    .filter(([k, v]) => k.startsWith('@') && String(v).trim() !== '')
    .map(([k, v]) => [k, /border-width$/.test(k) ? borderWidth(v) : v])
    .filter(([, v]) => v !== '');
  const explicit = new Set(set.map(([k]) => k));
  const known = new Set(THEME_GROUPS.flatMap((g) => g.vars.map((v) => v[0])));
  const out = [...set];
  for (const [k, v] of set) if (known.has(k)) for (const sib of responsiveVariants(k)) if (!explicit.has(sib)) out.push([sib, v]);
  return out;
}

// Site setting "Link underlines": 'always' (default) keeps every content link underlined; 'text' underlines only links in
// paragraphs and shows the underline on hover and keyboard focus for links in lists and tables; 'hover' does that for all.
function linkUnderlineLess(mode) {
  if (mode !== 'text' && mode !== 'hover') return '';
  const sel = mode === 'hover' ? ['p', 'li', 'td'] : ['li', 'td'];
  // a footer's sentences follow its paragraphs
  const where = [...sel.map((t) => `.tm-main ${t}`), ...(mode === 'hover' ? ['footer p'] : [])];
  const rest = where.map((w) => `${w} a:not([class])`).join(', ');
  const live = where.map((w) => `${w} a:not([class]):hover, ${w} a:not([class]):focus-visible`).join(', ');
  return `\n// ── link underlines (Site settings) ──\n${rest} { text-decoration: none; }\n${live} { text-decoration: underline; text-underline-offset: 2px; }\n`;
}

// The site colors an element's style overrides link to, as custom properties (only the ones in use). The dark-area values
// are the matching colors for dark areas; on a dark site they are the same as the page's own colors.
const DARK_TWIN = {
  '@global-background': '@page-background',
  '@global-muted-background': '@page-muted-background',
  '@global-primary-background': '@role-primary-dark',
  '@global-secondary-background': '@role-secondary-dark',
  '@global-color': '@inverse-global-color',
  '@global-emphasis-color': '@inverse-global-emphasis-color',
  '@global-muted-color': '@inverse-global-muted-color',
  '@global-border': '@inverse-global-border',
};
// Every site color an override can link to (the editor's preview defines them all so a new choice shows at once)
export const OVERRIDE_COLOR_VARS = () =>
  THEME_GROUPS.find((g) => g.group === 'Colors')
    .vars.map((v) => v[0])
    .filter((n) => !/link/.test(n));
const PROP = (v) => `--kv-${v.slice(1)}`;
const knownVars = (settings) =>
  new Set([
    ...definedVars(),
    ...[...`${PAGE_DEFAULTS}${settings.mode === 'dark' ? DARK_LESS : ''}`.matchAll(/^(@[a-z0-9-]+)\s*:/gm)].map((m) => m[1]),
    ...Object.keys(settings.theme || {}),
  ]);
function overrideVarsLess(vars, settings, known) {
  const ok = vars.filter((v) => known.has(v));
  if (!ok.length) return '';
  const dark = settings.mode === 'dark';
  const fallback = (n) => THEME_GROUPS.flatMap((g) => g.vars).find((x) => x[0] === n)?.[3];
  const twin = (v) => {
    const t = DARK_TWIN[v];
    if (!t) return v;
    // Primary and Secondary stay the color that was picked, unless this site set its own for dark areas. UIkit's
    // own dark-area version is white, which looks like the choice did not work.
    const brand = /^@global-(primary|secondary)-background$/.exec(v)?.[1];
    if (brand && !settings.theme?.[t] && !settings.theme?.[`@inverse-global-${brand}-background`]) return v;
    if (known.has(t)) return t;
    const d = fallback(t); // not defined for a light site: use the value the Theme panel shows for it
    return d && !d.startsWith('@') ? d : v;
  };
  const light = ok.map((v) => `${PROP(v)}: ${dark ? twin(v) : v};`).join(' ');
  const inv = ok
    .filter((v) => twin(v) !== v)
    .map((v) => `${PROP(v)}: ${twin(v)};`)
    .join(' ');
  return `\n// ── site colors used by element style overrides ──\n:root { ${light} }\n${
    inv && !dark ? `${DARK_SCOPES_LESS} { ${inv} }\n` : ''
  }`;
}
const DARK_SCOPES_LESS =
  '.uk-light, .uk-section-primary:not(.uk-preserve-color), .uk-section-secondary:not(.uk-preserve-color), .uk-card-primary:not(.uk-preserve-color), .uk-card-secondary:not(.uk-preserve-color)';

function themeLess(settings, vars = []) {
  const theme = settings.theme || {};
  const overrides = themeOverrides(theme)
    .map(([k, v]) => `${k}: ${v};`)
    .join('\n');
  const grad = theme['@page-background-end']
    ? `\nhtml { background: @page-background-end; }\nbody { background: linear-gradient(180deg, @page-background 0%, @page-background-end 100%) fixed; min-height: 100vh; }\n`
    : '';
  return `@import "${UIKIT_LESS}";\n${fontFaces(settings.fonts)}\n${PAGE_DEFAULTS}${settings.mode === 'dark' ? DARK_LESS : ''}// ── variable overrides (from Theme screen) ──\n${overrides}\n${SITE_LESS}\n// ── looks (navigation designs) ──\n${looksLess()}\n// ── tag pills ──\n${tagsLess()}\n${linkUnderlineLess(settings.linkUnderline)}${settings.mode === 'dark' ? grad : ''}${vars.length ? overrideVarsLess(vars, settings, knownVars(settings)) : ''}\n// ── custom Less ──\n${settings.customLess || ''}\n`;
}

// Less can load files and run code (@plugin, @import (inline), data-uri). Theme code comes from the site folder, which may be
// someone else's, so every file Less asks for must be inside UIkit's own folder. Anything else is refused.
const UIKIT_DIR = path.join(ROOT, 'node_modules/uikit');
class UikitOnlyFiles extends less.FileManager {
  supports() {
    return true;
  }
  supportsSync() {
    return true;
  }
  allow(filename, dir) {
    // UIkit's own Less asks for its pictures as "../../images/…" (data-uri). Those are UIkit's files too
    if (/^(\.\.\/)+images\/[\w./-]+$/.test(filename) && !filename.slice(filename.indexOf('images/')).includes('..')) return;
    const f = path.resolve(dir || '', filename);
    if (f !== UIKIT_DIR && !f.startsWith(UIKIT_DIR + path.sep))
      throw new Error(
        `Custom Less can't load “${filename}”: only UIkit's own files can be imported, and plugins and data-uri are turned off.`,
      );
  }
  // (Less decides between callbacks and promises by the number of parameters, so all five are named.)
  loadFile(filename, dir, options, environment, callback) {
    try {
      this.allow(filename, dir);
    } catch (e) {
      if (callback) return callback(e);
      return Promise.reject(e);
    }
    return super.loadFile(filename, dir, options, environment, callback);
  }
  // data-uri (which reads synchronously) looks for "../../images/…" from where the theme is compiled, not from UIkit's
  // folder. Without this the pictures aren't found and the CSS asks the site for files it doesn't have.
  loadFileSync(filename, dir, options, environment) {
    this.allow(filename, dir);
    const picture = /^(\.\.\/)+images\//.test(filename) && path.join(UIKIT_DIR, 'src', filename.slice(filename.indexOf('images/')));
    return super.loadFileSync(picture || filename, dir, options, environment);
  }
}
const SAFE_LESS = { javascriptEnabled: false, plugins: [{ install: (_less, pm) => pm.addFileManager(new UikitOnlyFiles()) }] };

let cache = { key: '', css: '' };

export async function compileTheme(settings = readJson(path.join(SITE, 'settings.json'), {}), vars = []) {
  const src = themeLess(settings, vars);
  if (cache.key === src) return cache.css;
  const out = await less.render(src, { filename: path.join(ROOT, 'theme.less'), ...SAFE_LESS });
  cache = { key: src, css: out.css };
  return out.css;
}

// Compile and also read back what every Style-panel variable currently evaluates to (so color wells and
// placeholders can show the real value, including ones that reference other variables).
let probeCache = { key: '', out: null };
export async function compileThemeWithValues(settings = readJson(path.join(SITE, 'settings.json'), {}), extra = [], vars = []) {
  const base = themeLess(settings, vars);
  const defined = new Set([...definedVars(), ...[...base.matchAll(/^(@[a-z0-9-]+)\s*:/gm)].map((m) => m[1])]);
  const names = [...new Set([...THEME_GROUPS.flatMap((g) => g.vars.map((v) => v[0])), ...extra])].filter((n) => defined.has(n));
  const probe = names.map((n, i) => `.kumi-probe-${i} { v: ${n}; }`).join('\n');
  const src = `${base}\n${probe}\n`;
  if (probeCache.key === src) return probeCache.out;
  const out = await less.render(src, { filename: path.join(ROOT, 'theme.less'), ...SAFE_LESS });
  const values = {};
  const css = out.css.replace(/\.kumi-probe-(\d+)\s*\{\s*v:\s*([^;]*);\s*\}\s*/g, (_, i, v) => {
    values[names[+i]] = v.trim();
    return '';
  });
  cache = { key: base, css };
  probeCache = { key: src, out: { css, values } };
  return probeCache.out;
}
