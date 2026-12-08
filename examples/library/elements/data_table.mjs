// Example add-on element: a table filled from one of the site's data tables (data/<name>.csv).
// Copy this file into <Kumi data folder>/library/elements/ and choose "Reload add-ons" (or restart Kumi).
export default (kit) => ({
  id: 'data_table',
  title: 'Data table',
  group: 'multiple',
  defaults: { table: '', striped: true, hover: false, size: '' },
  fields: {
    table: kit.sel('Table', () => [['Choose…', ''], ...kit.sources.table.names().map((n) => [n, n])], { tab: 'content' }),
    columns: kit.txt('Columns to show (comma separated, empty = all)', { tab: 'content' }),
    striped: kit.chk('Striped rows', { tab: 'settings' }),
    hover: kit.chk('Highlight row on hover', { tab: 'settings' }),
    size: kit.sel('Row spacing', [['Default', ''], ['Small', 'small'], ['Large', 'large']], { tab: 'settings' }),
    class: kit.COMMON_FIELDS.class,
  },
  render(p, ctx) {
    const rows = ctx.rows('table', p.table);
    if (!rows.length) return ctx.editor ? '<p class="uk-text-muted">Choose a data table in the settings.</p>' : '';
    const cols = String(p.columns || '').split(',').map((c) => c.trim()).filter(Boolean);
    const heads = cols.length ? cols : Object.keys(rows[0]);
    const cls = kit.cx('uk-table', 'uk-table-divider', p.striped && 'uk-table-striped', p.hover && 'uk-table-hover', p.size && `uk-table-${p.size}`, p.class);
    const th = heads.map((c) => `<th scope="col">${kit.esc(c)}</th>`).join('');
    const body = rows.map((r) => `<tr>${heads.map((c) => `<td>${kit.esc(r[c] ?? '')}</td>`).join('')}</tr>`).join('');
    return `<div class="uk-overflow-auto"><table class="${cls}"><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table></div>`;
  },
});
