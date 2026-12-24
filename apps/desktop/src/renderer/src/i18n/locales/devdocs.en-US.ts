/** 开发文档页的界面文本：机器翻译，未经人工复审，不确定准确性。 */
export default {
  find: {
    placeholder: 'Find in page',
    position: '{n} / {total}',
    none: 'No results',
    previous: 'Previous (Shift+Enter)',
    next: 'Next (Enter)',
    close: 'Close (Esc)'
  },
  sources: { newdev: 'New docs', legacy: 'Legacy archive' },
  sections: {
    'new-guide': 'Guides',
    'new-mcguide': 'Official docs',
    'new-api': 'API reference',
    mcguide: 'Guides',
    mcdocs: 'API docs',
    mconline: 'Courses'
  },
  filter: 'Filter by title',
  searchIn: 'Search in "{section}"',
  search: 'Search',
  fullText: {
    option: 'Search full text: {keyword}',
    title: 'Full-text search: "{keyword}"',
    help: 'Searches page text in the active docs source (case-insensitive): new docs use word-tokenized search, while the legacy archive matches the whole phrase. Click a snippet to open and locate it',
    summary: '{section} · Pages: {count}',
    count: 'Matches: {n}',
    official: 'View on the official site',
    close: 'Close search results',
    failed: 'Full-text search failed',
    empty: 'Nothing contains "{keyword}"',
    emptyHint: 'Try another keyword, or switch to another section and search again',
    truncated: 'Only the first {shown} pages are listed; see the rest on the official site'
  },
  toc: 'On this page',
  source: 'Content is read live from the official Minecraft developer site',
  openInBrowser: 'Open in browser',
  stale: 'Offline: showing cached content',
  updated: 'The official docs have been updated',
  failed: 'Failed to load the docs',
  retry: 'Retry',
  emptyPage: 'This page has no content on the official site',
  favorites: {
    title: 'Favorites {count}',
    empty:
      'No favorites yet. Open a page and click "Add to favorites"; a favorites tab then appears',
    add: 'Add to favorites',
    remove: 'In favorites'
  },
  welcome: {
    title: 'Pick a chapter on the left to read',
    description: '{section} · {count} pages',
    tipFilter: 'Filter the table of contents by title; groups can be collapsed',
    tipSearch:
      'Search at the top right: the list shows matching page and section titles; press Enter to search the full text',
    tipFavorite: 'Add pages you read often to favorites and open them from "Favorites" at the top',
    favorites: 'Favorites in this section'
  }
}
