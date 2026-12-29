// The manual as a page on the screen: the language list at the top and the chapters at the side.
// Runs after manual-language.js, inside the finished page.
(() => {
  const { blocksIn, messageOf, htmlOf } = manualLanguage;
  const { languages, translations } = JSON.parse(document.getElementById('facts').textContent);
  const STORAGE_KEY = 'blackbox-manual-language';
  const picker = document.getElementById('language');

  // the build found the texts the same way, so the order of the translations is the order found here
  const positions = new Map();
  const blocks = blocksIn(document.querySelector('main')).map((element) => {
    const english = element.innerHTML;
    const message = messageOf(english);
    if (!positions.has(message)) positions.set(message, positions.size);
    return { element, english, position: positions.get(message) };
  });

  const fillSide = () => {
    document.getElementById('side').innerHTML = [...document.querySelectorAll('.toc-grid a')]
      .map((link) => {
        const title = link.querySelector('.tt').cloneNode(true);
        title.querySelector('i')?.remove();
        return `<a href="${link.getAttribute('href')}"><span>${link.querySelector('.tn').textContent}</span>${title.innerHTML}</a>`;
      })
      .join('');
  };

  const show = (language) => {
    // keep the place: texts get longer and shorter, the line being read should stay where it is
    const read = blocks.find(({ element }) => element.getBoundingClientRect().bottom > 60);
    const before = read?.element.getBoundingClientRect().top ?? 0;
    const own = translations[language];
    for (const { element, english, position } of blocks) {
      const translation = own?.[position];
      const html = translation ? htmlOf(translation, english) : english;
      if (element.innerHTML !== html) element.innerHTML = html;
      if (own && !translation) element.lang = 'en';
      else element.removeAttribute('lang');
    }
    document.documentElement.lang = language;
    document.title = `${document.querySelector('.bar b').textContent} · ${document.querySelector('.cv-kicker').textContent.split(' · ')[0]}`;
    picker.value = language;
    fillSide();
    if (scrollY > 0 && read) scrollBy({ top: read.element.getBoundingClientRect().top - before, behavior: 'instant' });
  };

  const nearest = (tag) => {
    const wanted = String(tag ?? '').toLowerCase();
    const codes = Object.keys(languages);
    return codes.find((code) => code.toLowerCase() === wanted) ?? codes.find((code) => code.toLowerCase().split('-')[0] === wanted.split('-')[0]);
  };
  let kept = null;
  try {
    kept = localStorage.getItem(STORAGE_KEY);
  } catch {
    // no storage for a file opened from disk in some browsers: the browser's language is used
  }
  const asked = new URLSearchParams(location.search).get('lang');
  show([asked, kept, ...(navigator.languages ?? [])].map(nearest).find(Boolean) ?? 'en');

  picker.addEventListener('change', () => {
    show(picker.value);
    try {
      localStorage.setItem(STORAGE_KEY, picker.value);
    } catch {
      // the choice then lasts until the page is closed
    }
  });
})();
