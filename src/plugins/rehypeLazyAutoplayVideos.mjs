/**
 * Markdown videos: turn `autoplay` into "play when on screen".
 *
 * The prose videos are written as `<video autoplay muted loop playsinline
 * preload="none">`. Browsers ignore preload="none" when autoplay is present,
 * so every clip on the page started downloading at once on load: all ten on
 * the CMU teaching page (~2 MB plus posters), six on the OctaPulse role page.
 * On the site's single HTTP/2 connection that competes with the page's own
 * assets and, after a route change, with the next page (see the video note
 * in Layout.astro's astro:before-swap handler).
 *
 * This drops `autoplay` and marks the element `data-autoplay`; the observer in
 * Layout.astro plays each one once it scrolls into view and pauses it when it
 * leaves. Posters after the first video move to `data-poster` too (the ten
 * teaching posters were ~760 KB fetched up front); Layout.astro restores each
 * one shortly before it scrolls into view. Authoring is unchanged. Handles both parsed elements and raw HTML
 * nodes, since raw HTML in .md can reach rehype either way.
 */
export default function rehypeLazyAutoplayVideos() {
  return (tree) => {
    let seen = 0;
    const deferPoster = (props) => {
      if (seen++ === 0 || !props.poster) return;
      props.dataPoster = props.poster;
      delete props.poster;
    };
    const visit = (node) => {
      if (node.type === 'element' && node.tagName === 'video' && node.properties && 'autoPlay' in node.properties) {
        delete node.properties.autoPlay;
        node.properties.dataAutoplay = '';
        if (!node.properties.preload) node.properties.preload = 'none';
        deferPoster(node.properties);
      } else if (node.type === 'raw' && typeof node.value === 'string' && /<video\b/i.test(node.value)) {
        node.value = node.value.replace(/<video\b([^>]*)>/gi, (m, attrs) => {
          if (!/\bautoplay\b/i.test(attrs)) return m;
          let a = attrs.replace(/\s+autoplay\b(="[^"]*")?/i, '');
          if (seen++ > 0) a = a.replace(/\sposter=/i, ' data-poster=');
          return `<video${a} data-autoplay>`;
        });
      }
      if (node.children) node.children.forEach(visit);
    };
    visit(tree);
  };
}
