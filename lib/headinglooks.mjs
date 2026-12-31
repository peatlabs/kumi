// The sizes a heading can be given to look like, whatever its HTML element is
export const HEADING_LOOKS = [
  ['Default', ''],
  ['2X-Large', 'heading-2xlarge'],
  ['X-Large', 'heading-xlarge'],
  ['Large', 'heading-large'],
  ['Medium', 'heading-medium'],
  ['Small', 'heading-small'],
  ['Label (small spaced capitals)', 'label'],
  ['Like H1', 'h1'],
  ['Like H2', 'h2'],
  ['Like H3', 'h3'],
  ['Like H4', 'h4'],
  ['Like H5', 'h5'],
  ['Like H6', 'h6'],
];
export const lookClass = (look) => look && (look === 'label' ? 'tm-label' : `uk-${look}`);
