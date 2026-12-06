// Markdown for Text elements. Same setup as the Patchdex site: raw HTML allowed, {.uk-class} attributes,
// and UIkit classes added to tables automatically.
import MarkdownIt from 'markdown-it';
import attrs from 'markdown-it-attrs';

const md = new MarkdownIt({ html: true, linkify: true, typographer: false }).use(attrs);
const defaultTable = md.renderer.rules.table_open;
md.renderer.rules.table_open = (tokens, idx, options, env, self) => {
  tokens[idx].attrJoin('class', 'uk-table uk-table-divider uk-table-small');
  return defaultTable ? defaultTable(tokens, idx, options, env, self) : self.renderToken(tokens, idx, options);
};

export const renderMarkdown = (src) => md.render(src);
