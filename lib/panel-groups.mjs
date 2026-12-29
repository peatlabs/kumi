// Right-panel sections. Each entry: [section title, keys (a trailing * matches a prefix), optional tab to move them to].
// Fields shared by every element (position, spacing, identity) are grouped once, at the bottom.
const LINK = [
  'Link',
  ['link', 'link_text', 'link_label', 'link_target', 'link_panel', 'link_title', 'link_image', 'link_download', 'link_style'],
];
const TEXT_ITEM = ['Text', ['title', 'meta', 'subtitle', 'content', 'caption']];
const PLAY = ['Playback', ['autoplay', 'interval']];
const CTRL = ['Controls', ['arrows', 'dots']];

const PER_ELEMENT = {
  section: [
    ['Background', ['style', 'background_color', 'image', 'image_*', 'overlay']],
    ['Text', ['text_color', 'text_size', 'text_align', 'text_align_small']],
    ['Spacing', ['padding', 'remove_*', 'border_top']],
    ['Height', ['height', 'height_value', 'vertical_align']],
    ['Behavior', ['sticky', 'html_element'], 'advanced'],
  ],
  row: [
    [
      'Row',
      [
        'width',
        'block_align',
        'column_gap',
        'row_gap',
        'divider',
        'match',
        'alignment',
        'vertical_align',
        'text_align',
        'text_align_small',
      ],
    ],
  ],
  column: [
    ['Column', ['order_first', 'style', 'padding', 'text_color', 'vertical_align', 'text_align', 'text_align_small']],
    ['Width', ['width_*']],
  ],
  headline: [
    ['Text', ['title']],
    ['Heading', ['title_element', 'style', 'decoration', 'text_align', 'text_align_small']],
    ['Color', ['color', 'custom_color']],
  ],
  text: [
    ['Text', ['content', 'format']],
    [
      'Text',
      ['text_size', 'color', 'custom_color', 'columns', 'column_divider', 'dropcap', 'indent_distance', 'text_align', 'text_align_small'],
    ],
  ],
  image: [
    ['Image', ['src', 'alt', 'decorative', 'inline', 'credit']],
    LINK,
    ['Size', ['width', 'height', 'loading']],
    ['Look', ['img_class', 'radius', 'shadow', 'fill', 'frame']],
  ],
  button: [['Buttons', ['size', 'fullwidth', 'gap']]],
  button_item: [['Button', ['content', 'style']], LINK, ['Color', ['custom_*']]],
  icon: [['Icon', ['icon', 'label', 'ratio', 'style', 'color', 'custom_color']], LINK],
  list: [
    ['Layout', ['layout', 'separator']],
    ['Icons', ['auto_icon', 'icon_*']],
    ['List', ['style', 'divider', 'striped', 'size', 'color', 'text_align', 'text_align_small']],
  ],
  list_item: [['Item', ['content', 'icon']], LINK],
  accordion: [
    ['Behavior', ['multiple', 'collapsible', 'open_first', 'deeplinks']],
    ['Title', ['title_element']],
  ],
  grid: [
    ['Grid', ['columns', 'columns_small', 'gap']],
    ['Item', ['panel', 'link_panel', 'content_class', 'link_style']],
    ['Title', ['title_*']],
    ['Filter', ['filter', 'filter_*']],
  ],
  grid_item: [['Image', ['image', 'alt', 'decorative']], TEXT_ITEM, LINK, ['Tags', ['tags']]],
  navbar: [
    ['Menu', ['menu']],
    ['Logo', ['show_logo', 'logo_*']],
    ['Layout', ['mobile_button', 'toggle_side', 'menu_side', 'align', 'fit', 'mobile', 'transparent', 'dropbar']],
  ],
  menu_button: [
    ['Menu', ['menu', 'look', 'label']],
    ['Button', ['show', 'breakpoint', 'side']],
  ],
  switcher: [
    ['Navigation', ['style', 'nav_*', 'gap', 'alignment']],
    ['Small screens', ['small_*']],
    ['Attributes', ['note_class'], 'advanced'],
    ['Behavior', ['deeplinks'], 'advanced'],
  ],
  table: [
    ['Content', ['header', 'caption']],
    ['Table', ['style', 'small', 'responsive']],
  ],
  table_builder: [
    ['Content', ['edit', 'caption']],
    ['Header', ['header_*']],
    ['Table', ['style', 'small', 'middle', 'responsive', 'frame']],
    ['Sticky', ['sticky_*']],
  ],
  slideshow: [['Slideshow', ['ratio']], PLAY, CTRL, ['Behavior', ['deeplinks'], 'advanced']],
  slideshow_item: [['Image', ['image', 'alt']], TEXT_ITEM],
  gallery: [
    ['Gallery', ['columns', 'gap', 'lightbox']],
    ['Filter', ['filter', 'filter_*']],
  ],
  gallery_item: [
    ['Image', ['image', 'alt', 'caption']],
    ['Tags', ['tags']],
  ],
  overlay: [['Image', ['image', 'alt']], TEXT_ITEM, LINK, ['Overlay', ['overlay_*', 'hover', 'title_element']]],
  video: [
    ['Source', ['src', 'poster', 'thumb', 'title']],
    ['Playback', ['start', 'end', 'mute', 'loop', 'autoplay', 'once', 'again_label']],
    ['Player', ['controls', 'fullscreen', 'keyboard', 'annotations', 'overlays', 'color']],
    ['Captions & language', ['captions', 'caption_lang', 'lang']],
    ['Privacy', ['privacy', 'related']],
    ['Size', ['max_width', 'custom_width', 'align', 'ratio', 'width', 'height']],
  ],
  placeholder: [['Placeholder', ['title', 'note', 'ratio', 'frame']]],
  panel_slider: [['Layout', ['columns_*', 'gap', 'center', 'finite', 'card']], PLAY, CTRL],
  panel_slider_item: [['Image', ['image', 'alt']], TEXT_ITEM, LINK],
  overlay_slider: [
    ['Layout', ['columns_*', 'gap', 'center', 'finite', 'ratio']],
    ['Overlay', ['overlay', 'overlay_position', 'hover']],
    PLAY,
    CTRL,
  ],
  overlay_slider_item: [['Image', ['image', 'alt']], TEXT_ITEM, LINK],
  nav: [['Menu', ['style', 'divider']]],
  nav_item: [
    ['Item', ['type', 'label', 'link']],
    ['Link', ['link_*']],
    ['State', ['active', 'disabled']],
  ],
  breadcrumb: [['Menu', ['aria_label']]],
  breadcrumb_item: [
    ['Item', ['label', 'link']],
    ['Icon', ['icon', 'icon_only']],
    ['Link', ['link_*']],
  ],
  subnav: [['Menu', ['style', 'alignment']]],
  subnav_item: [
    ['Item', ['label', 'link']],
    ['Link', ['link_*']],
    ['State', ['active', 'disabled']],
  ],
  panel: [
    ['Image', ['image', 'alt', 'image_*']],
    ['Text', ['title', 'meta', 'content']],
    LINK,
    ['Panel', ['style', 'padding', 'panel_hover', 'fill_height', 'panel_element', 'text_align', 'text_align_small']],
    ['Title', ['title_*']],
    ['Meta', ['meta_*']],
    ['Content', ['content_*']],
  ],
  totop: [['Button', ['label', 'fixed']]],
  site_title: [['Text', ['text_align', 'text_align_small']]],
};

const COMMON = [
  [
    'Layout',
    [
      'position',
      'offset_*',
      'z_index',
      'box_width',
      'box_width_from',
      'box_align',
      'box_align_small',
      'text_align',
      'text_align_small',
      'margin_top',
      'margin_bottom',
      'line_above',
      'animation',
    ],
    'settings',
  ],
  ['Identity', ['name', 'anchor', 'class', 'aria_label'], 'advanced'],
  ['Attributes', ['attributes'], 'advanced'],
  ['Visibility', ['start_hidden', 'hide_on'], 'advanced'],
  ['Custom CSS', ['custom_css'], 'overrides'],
];

// Fields that get a small heading of their own inside a section instead of a label (the panel hides the label).
const SUBHEADS = { switcher: { style: 'Style', nav_position: 'Position', alignment: 'Alignment' } };

const matches = (k, pat) => (pat.endsWith('*') ? k.startsWith(pat.slice(0, -1)) : k === pat);

// Add `group` (and, where listed, `tab`) to the fields of one element. Fields already carrying a group are left alone.
function groupOne(d, rules) {
  for (const [group, keys, tab] of rules) {
    for (const k of Object.keys(d.fields)) {
      const f = d.fields[k];
      if (f.group || !keys.some((p) => matches(k, p))) continue;
      d.fields[k] = { ...f, group, ...(tab && { tab }) };
    }
  }
}

// `elements` is the registry (built-ins and add-ons). Add-ons that set their own `group` per field keep it.
export function applyGroups(elements) {
  for (const [id, d] of Object.entries(elements)) {
    if (!d.fields) continue;
    if (PER_ELEMENT[id]) groupOne(d, PER_ELEMENT[id]);
    groupOne(d, COMMON);
    for (const [k, sub] of Object.entries(SUBHEADS[id] || {})) if (d.fields[k]) d.fields[k] = { ...d.fields[k], label: sub };
    // On the Settings tab, an element's own look settings sit in "Style", above the shared "Layout" section.
    const own = new Set(
      Object.values(d.fields)
        .filter((f) => (f.tab || 'content') === 'settings' && f.group && f.group !== 'Layout')
        .map((f) => f.group),
    );
    if (own.size === 1) {
      const [g] = own;
      for (const [k, f] of Object.entries(d.fields))
        if ((f.tab || 'content') === 'settings' && f.group === g) d.fields[k] = { ...f, group: 'Style' };
    }
  }
}
