/** Where Glyphwalker lives on the web, for the Credits, the crash card and anything else that points there. */
export const SOURCE_URL = 'https://github.com/tonidezman/glyphwalker';
export const ISSUES_URL = `${SOURCE_URL}/issues`;
export const SITE_URL = 'https://tonidezman.github.io/glyphwalker/';

/** A URL as a person reads it aloud: no scheme. */
export const bare = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');
