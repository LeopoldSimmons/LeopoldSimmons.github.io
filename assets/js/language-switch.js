(() => {
  const toggle = document.querySelector('.language-toggle');
  const content = document.querySelector('.page__content');
  const sidebar = document.querySelector('#main > .sidebar');
  if (!toggle || !content || !sidebar || !window.fetch || !history.pushState) return;

  const navLinks = (root) => [
    ...root.querySelectorAll('#site-nav .visible-links a'),
    ...root.querySelectorAll('#site-nav .hidden-links a')
  ];
  const localePaths = new Set([location.pathname, new URL(toggle.href).pathname]);
  const origin = location.origin;
  const cache = new Map();
  let currentPath = location.pathname;
  let change = 0;
  let pending = false;

  function snapshot(root) {
    const body = root.querySelector('.page__content');
    const author = root.querySelector('#main > .sidebar');
    const link = root.querySelector('.language-toggle');
    const language = root.documentElement.lang;
    const links = navLinks(root).map((a) => ({ href: a.getAttribute('href'), text: a.textContent }));
    if (!body || !author || !link || !language || !links.length) throw new Error('Incomplete homepage');
    return { body, author, link: link.cloneNode(true), language, links, title: root.title };
  }

  const first = snapshot(document);
  first.body = first.body.cloneNode(true);
  first.author = first.author.cloneNode(true);
  cache.set(currentPath, Promise.resolve(first));

  function load(path) {
    if (!cache.has(path)) {
      cache.set(path, fetch(path, { mode: 'same-origin' }).then(async (response) => {
        if (!response.ok || new URL(response.url).pathname !== path) throw new Error('Homepage unavailable');
        return snapshot(new DOMParser().parseFromString(await response.text(), 'text/html'));
      }).catch((error) => {
        cache.delete(path);
        throw error;
      }));
    }
    return cache.get(path);
  }

  function anchor(hash) {
    try { return document.getElementById(decodeURIComponent(hash.slice(1))); }
    catch (_) { return null; }
  }

  function currentSection() {
    if (window.scrollY < 8) return -1;
    const current = navLinks(document);
    let index = -1;
    current.forEach((link, i) => {
      const node = anchor(link.hash);
      if (node && node.getBoundingClientRect().top <= 125) index = i;
    });
    return index;
  }

  function swap(next) {
    const currentLinks = navLinks(document);
    if (currentLinks.length !== next.links.length) throw new Error('Navigation changed');

    // Leave the existing visitor map in place so its third-party script does not reload.
    const map = content.querySelector('#mapmyvisitors')?.parentElement;
    const newBody = next.body.cloneNode(true);
    const newMap = newBody.querySelector('#mapmyvisitors')?.parentElement;
    if (map?.parentElement === content && newMap?.parentElement === newBody) {
      const before = [];
      const after = [];
      let seenMap = false;
      for (const node of newBody.childNodes) {
        if (node === newMap) seenMap = true;
        else (seenMap ? after : before).push(node);
      }
      for (const node of [...content.childNodes]) if (node !== map) node.remove();
      map.before(...before);
      map.after(...after);
    } else {
      newBody.querySelectorAll('script').forEach((script) => script.remove());
      content.replaceChildren(...newBody.childNodes);
    }
    sidebar.replaceChildren(...next.author.cloneNode(true).childNodes);
    currentLinks.forEach((link, i) => {
      link.setAttribute('href', next.links[i].href);
      link.textContent = next.links[i].text;
    });
    for (const attr of ['href', 'lang', 'hreflang', 'aria-label']) {
      toggle.setAttribute(attr, next.link.getAttribute(attr));
    }
    toggle.querySelector('span').textContent = next.link.querySelector('span').textContent;
    document.documentElement.lang = next.language;
    document.title = next.title;

    const nav = document.querySelector('#site-nav');
    const visible = nav.querySelector('.visible-links');
    const hidden = nav.querySelector('.hidden-links');
    visible.append(...hidden.children);
    hidden.classList.add('hidden');
    nav.querySelector('button').classList.remove('close');
    if (Array.isArray(window.breaks)) window.breaks.length = 0;
    window.dispatchEvent(new Event('resize'));
  }

  toggle.addEventListener('pointerenter', () => load(new URL(toggle.href).pathname).catch(() => {}));
  toggle.addEventListener('focus', () => load(new URL(toggle.href).pathname).catch(() => {}));

  async function switchTo(url, push, section = -1) {
    const token = ++change;
    pending = true;
    toggle.setAttribute('aria-busy', 'true');
    try {
      const next = await load(url.pathname);
      if (token !== change) return;
      swap(next);
      if (push) {
        if (section >= 0) url.hash = new URL(next.links[section].href, origin).hash;
        history.pushState(null, '', url);
      }
      currentPath = url.pathname;
      const node = anchor(url.hash);
      if (node) node.scrollIntoView({ behavior: 'instant', block: 'start' });
      else window.scrollTo({ top: 0, behavior: 'instant' });
    } catch (_) {
      if (token === change) {
        if (push) location.assign(url);
        else location.reload();
      }
    } finally {
      if (token === change) {
        pending = false;
        toggle.removeAttribute('aria-busy');
      }
    }
  }

  toggle.addEventListener('click', (event) => {
    const url = new URL(toggle.href);
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
      || url.origin !== origin || !localePaths.has(url.pathname)) return;
    event.preventDefault();
    if (!pending) switchTo(url, true, currentSection());
  });

  window.addEventListener('popstate', () => {
    if (localePaths.has(location.pathname) && location.pathname !== currentPath) {
      switchTo(new URL(location.href), false);
    } else if (pending) {
      change++;
      pending = false;
      toggle.removeAttribute('aria-busy');
    }
  });
})();
