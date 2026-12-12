// A UIkit icon guessed from a link: mailto: becomes mail, facebook.com becomes facebook, and so on.
const HOSTS = [
  [/(^|\.)(facebook|fb)\.(com|me)$/, 'facebook'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)linkedin\.com$/, 'linkedin'],
  [/(^|\.)(x\.com|twitter\.com)$/, 'x'],
  [/(^|\.)github\.com$/, 'github'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)pinterest\.[a-z.]+$/, 'pinterest'],
  [/(^|\.)threads\.(net|com)$/, 'threads'],
  [/(^|\.)bsky\.app$/, 'bluesky'],
  [/(^|\.)reddit\.com$/, 'reddit'],
  [/(^|\.)(wa\.me|whatsapp\.com)$/, 'whatsapp'],
  [/(^|\.)(t\.me|telegram\.org)$/, 'telegram'],
  [/(^|\.)twitch\.tv$/, 'twitch'],
  [/(^|\.)vimeo\.com$/, 'vimeo'],
  [/(^|\.)soundcloud\.com$/, 'soundcloud'],
  [/(^|\.)flickr\.com$/, 'flickr'],
  [/(^|\.)tumblr\.com$/, 'tumblr'],
  [/(^|\.)(discord\.gg|discord\.com)$/, 'discord'],
  [/(^|\.)behance\.net$/, 'behance'],
  [/(^|\.)dribbble\.com$/, 'dribbble'],
  [/(^|\.)yelp\.com$/, 'yelp'],
  [/(^|\.)etsy\.com$/, 'etsy'],
  [/(^|\.)xing\.com$/, 'xing'],
];
export function guessIcon(href) {
  const h = String(href || '').trim();
  if (!h) return '';
  if (/^mailto:/i.test(h)) return 'mail';
  if (/^tel:/i.test(h)) return 'receiver';
  if (/^sms:/i.test(h)) return 'comment';
  let host;
  try {
    host = new URL(h).hostname.toLowerCase();
  } catch {
    return '';
  }
  for (const [re, icon] of HOSTS) if (re.test(host)) return icon;
  return /^https?:/i.test(h) ? 'link' : '';
}
