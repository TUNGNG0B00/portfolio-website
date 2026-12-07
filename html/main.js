/* ============================================================
   Tung Ngo - Portfolio
   ============================================================ */

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const scrollBehavior = prefersReducedMotion ? 'auto' : 'smooth';


/* ---------- Navigation helpers ---------- */

function scrollToSection(sectionId) {
    const section = document.getElementById(sectionId);
    if (section) {
        section.scrollIntoView({ behavior: scrollBehavior });
    }
}

function viewCode(url) {
    window.open(url, '_blank', 'noopener');
}

function livePreview(url) {
    window.open(url, '_blank', 'noopener');
}


/* ---------- Loading screen ----------
   Cycles a greeting in each language spoken, then reveals the page.
   Scrolling is locked by CSS until this finishes.                     */

document.addEventListener('DOMContentLoaded', function () {
    const greetings = [
        { text: 'Hello',    lang: 'en' },
        { text: 'Привет',   lang: 'ru' },
        { text: 'Xin chào', lang: 'vi' }
    ];
    const greetingDiv = document.getElementById('greetingText');
    const loadingScreen = document.getElementById('loadingScreen');
    let greetingIndex = 0;

    function unlockPage() {
        document.body.style.overflow = 'auto';
        if (loadingScreen && loadingScreen.parentNode) {
            loadingScreen.style.opacity = '0';
            setTimeout(function () {
                if (loadingScreen.parentNode) {
                    loadingScreen.parentNode.removeChild(loadingScreen);
                }
            }, 600);
        }
    }

    // Once per visit: any page of the site counts, so coming back to
    // home from the design page (or with Back) skips the greeting.
    let seen = false;
    try {
        seen = !!sessionStorage.getItem('introSeen');
        sessionStorage.setItem('introSeen', '1');
    } catch (e) { /* storage unavailable */ }

    if (seen && loadingScreen && loadingScreen.parentNode) {
        loadingScreen.parentNode.removeChild(loadingScreen);
    }

    // Safety net: never trap the visitor on the loading screen.
    setTimeout(unlockPage, 6000);

    if (seen || !greetingDiv || !loadingScreen) {
        unlockPage();
        return;
    }

    // Typed like a terminal: each greeting is keyed in, held, then
    // backspaced before the next. Reduced motion shows each one whole.
    const instant = prefersReducedMotion;

    function type(entry, done) {
        greetingDiv.setAttribute('lang', entry.lang);
        if (instant) {
            greetingDiv.textContent = entry.text;
            setTimeout(done, 800);
            return;
        }
        let i = 0;
        (function step() {
            i += 1;
            greetingDiv.textContent = entry.text.slice(0, i);
            setTimeout(i < entry.text.length ? step : done, i < entry.text.length ? 72 : 520);
        })();
    }

    function erase(done) {
        if (instant) {
            greetingDiv.textContent = '';
            done();
            return;
        }
        (function step() {
            const text = greetingDiv.textContent;
            if (!text.length) { done(); return; }
            greetingDiv.textContent = text.slice(0, -1);
            setTimeout(step, 26);
        })();
    }

    function next() {
        const entry = greetings[greetingIndex];
        greetingIndex += 1;
        type(entry, function () {
            if (greetingIndex >= greetings.length) {
                unlockPage();
            } else {
                erase(next);
            }
        });
    }

    greetingDiv.textContent = '';
    greetingDiv.style.opacity = '1';
    next();
});


/* ---------- Lazy video loading ----------
   Clips are not fetched until they scroll into view, and pause again
   on the way out to save decode time. A poster frame stands in until
   the file arrives.                                                   */

function playVideo(video) {
    if (!video) return;
    if (!video.src && video.dataset.src) {
        video.src = video.dataset.src;
    }
    const played = video.play();
    if (played && played.catch) {
        played.catch(function () { /* autoplay blocked, harmless */ });
    }
}

function initLazyVideos() {
    const videos = document.querySelectorAll('video[data-src]');
    if (!videos.length) return;

    if (!('IntersectionObserver' in window)) {
        videos.forEach(playVideo);
        return;
    }

    const observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
            const video = entry.target;
            if (entry.isIntersecting) {
                playVideo(video);
            } else if (!video.paused) {
                video.pause();
            }
        });
    }, { rootMargin: '200px', threshold: 0.1 });

    videos.forEach(function (v) { observer.observe(v); });
}


/* ---------- Odin slideshow ---------- */

let slideIndex = 1;

function plusSlides(n) {
    showSlides(slideIndex += n);
}

function currentSlide(n) {
    showSlides(slideIndex = n);
}

function showSlides(n) {
    const slides = document.getElementsByClassName('slide');
    const dots = document.getElementsByClassName('dot');

    if (!slides.length) return;

    // Wrap around at both ends.
    if (n > slides.length) { slideIndex = 1; }
    if (n < 1) { slideIndex = slides.length; }

    for (const slide of slides) {
        slide.classList.remove('is-active');
    }
    for (const dot of dots) {
        dot.classList.remove('active');
        dot.removeAttribute('aria-current');
    }

    const active = slides[slideIndex - 1];
    active.classList.add('is-active');

    const dot = dots[slideIndex - 1];
    if (dot) {
        dot.classList.add('active');
        dot.setAttribute('aria-current', 'true');
    }

    // A hidden slide never intersects, so start its clip directly.
    playVideo(active.querySelector('video[data-src]'));
}

/* Arrow keys, but only while the slideshow is actually on screen. */
function initSlideKeys() {
    document.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        if (e.altKey || e.ctrlKey || e.metaKey) return;

        const odin = document.getElementById('odin');
        if (!odin) return;

        const box = odin.getBoundingClientRect();
        const onScreen = box.top < window.innerHeight * 0.6 && box.bottom > window.innerHeight * 0.4;
        if (!onScreen) return;

        e.preventDefault();
        plusSlides(e.key === 'ArrowRight' ? 1 : -1);
    });
}

/* Swipe, since the arrows are small on a phone. */
function initSlideSwipe() {
    const box = document.querySelector('.slideshow');
    if (!box) return;

    let startX = null;
    let startY = null;

    box.addEventListener('touchstart', function (e) {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
    }, { passive: true });

    box.addEventListener('touchend', function (e) {
        if (startX === null) return;
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;

        // Horizontal intent only, so vertical scrolling still works.
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
            plusSlides(dx < 0 ? 1 : -1);
        }
        startX = null;
        startY = null;
    }, { passive: true });
}


/* ---------- Technology marquee ----------
   Icons whose file is missing are dropped, then the remaining row is
   duplicated so the -50% scroll loops seamlessly. Adding a new icon
   file is therefore the only step needed to show it.                  */

function setupMarquee(marquee) {
    const track = marquee.querySelector('.marquee-track');
    if (!track) return;

    const images = Array.from(track.querySelectorAll('img'));
    let pending = images.length;

    function finish() {
        const items = Array.from(track.children);
        if (!items.length) {
            marquee.remove();
            return;
        }
        items.forEach(function (node) {
            const copy = node.cloneNode(true);
            copy.setAttribute('aria-hidden', 'true');
            track.appendChild(copy);
        });
    }

    function settle() {
        pending -= 1;
        if (pending <= 0) finish();
    }

    if (!images.length) {
        finish();
        return;
    }

    images.forEach(function (img) {
        if (img.complete) {
            if (!img.naturalWidth) img.remove();
            settle();
        } else {
            img.addEventListener('load', settle, { once: true });
            img.addEventListener('error', function () {
                img.remove();
                settle();
            }, { once: true });
        }
    });
}


/* ---------- Day / night mode ---------- */

function applyMode(isNight) {
    document.body.classList.toggle('night-mode', isNight);

    const icon = document.querySelector('.icon-day-night');
    if (icon) {
        icon.src = isNight ? 'nighticon.png' : 'dayicon.png';
        icon.alt = '';
    }

    // The browser chrome follows the page's own background colour.
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) {
        const bg = getComputedStyle(document.body).getPropertyValue('--bg').trim();
        themeColor.setAttribute('content', bg || (isNight ? '#0c0e15' : '#ffffff'));
    }

    try {
        localStorage.setItem('theme', isNight ? 'night' : 'day');
    } catch (e) { /* storage unavailable */ }

    // Canvas art (code rain, hologram) redraws in the new palette.
    document.dispatchEvent(new CustomEvent('themechange', { detail: { night: isNight } }));
}

/* Day and night melt into each other slowly instead of snapping: the
   browser photographs the page, applies the new theme underneath, and
   cross-fades the two (style.css sets the pace). Browsers without view
   transitions, and visitors who prefer less motion, switch at once.   */
function switchMode(checkbox) {
    const isNight = checkbox.checked;
    const root = document.documentElement;

    if (prefersReducedMotion || typeof document.startViewTransition !== 'function') {
        applyMode(isNight);
        return;
    }

    root.classList.add('theme-shift');
    let shift;
    try {
        shift = document.startViewTransition(function () { applyMode(isNight); });
    } catch (e) {
        root.classList.remove('theme-shift');
        applyMode(isNight);
        return;
    }
    shift.ready.catch(function () { /* skipped: the theme still applied */ });
    shift.finished.finally(function () { root.classList.remove('theme-shift'); });
}


/* ---------- Scroll-triggered fade in ---------- */

function initFadeIn() {
    const targets = document.querySelectorAll('.fade-effect');

    if (!('IntersectionObserver' in window)) {
        targets.forEach(function (t) { t.classList.add('visible'); });
        return;
    }

    const observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
            }
        });
    }, { root: null, rootMargin: '0px 0px -60px 0px', threshold: 0.08 });

    targets.forEach(function (target) { observer.observe(target); });
}


/* ---------- Scroll-driven UI ----------
   Progress bar, nav state, active section, scroll hint and the
   back-to-top button all update from one throttled handler.          */

let navEl = null;
let navMenuEl = null;
let navLinks = [];
let navSections = [];

function updateScrollUI() {
    const y = window.scrollY;
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;

    // Reading progress
    const bar = document.getElementById('scrollProgress');
    if (bar) {
        bar.style.width = (max > 0 ? (y / max) * 100 : 0) + '%';
    }

    // Solid nav once the hero is nearly behind us, or while the menu is open.
    if (navEl) {
        const hero = document.getElementById('top');
        const threshold = hero ? hero.offsetHeight - 90 : 80;
        const menuOpen = navMenuEl && navMenuEl.classList.contains('is-open');
        navEl.classList.toggle('is-solid', y > threshold || !!menuOpen);
    }

    // Scroll hint
    const hint = document.getElementById('scrollHint');
    if (hint) {
        hint.classList.toggle('hide', y > 20);
    }

    // Back to top
    const toTop = document.getElementById('toTop');
    if (toTop) {
        toTop.classList.toggle('is-visible', y > window.innerHeight);
    }

    // Which section are we in
    if (navSections.length) {
        const probe = y + 140;
        let current = -1;
        navSections.forEach(function (section, i) {
            if (section && section.offsetTop <= probe) current = i;
        });
        navLinks.forEach(function (link, i) {
            const on = i === current;
            link.classList.toggle('is-current', on);
            if (on) {
                link.setAttribute('aria-current', 'true');
            } else {
                link.removeAttribute('aria-current');
            }
        });
    }
}

let scrollQueued = false;

function onScroll() {
    if (scrollQueued) return;
    scrollQueued = true;
    window.requestAnimationFrame(function () {
        updateScrollUI();
        scrollQueued = false;
    });
}

window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', onScroll, { passive: true });


/* ---------- Navigation behaviour ---------- */

function initNav() {
    navEl = document.getElementById('nav');
    navMenuEl = document.getElementById('navMenu');
    const toggle = document.getElementById('navToggle');

    navLinks = Array.from(document.querySelectorAll('.nav-menu a[data-nav]'));
    navSections = navLinks.map(function (link) {
        return document.querySelector(link.getAttribute('href'));
    });

    function closeMenu() {
        if (!navMenuEl) return;
        navMenuEl.classList.remove('is-open');
        if (toggle) toggle.setAttribute('aria-expanded', 'false');
    }

    if (toggle && navMenuEl) {
        toggle.addEventListener('click', function () {
            const open = navMenuEl.classList.toggle('is-open');
            toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            updateScrollUI();
        });
    }

    // Any menu choice closes the mobile menu, including plain links
    // such as the design page's own Contact section.
    if (navMenuEl) {
        navMenuEl.querySelectorAll('a').forEach(function (link) {
            link.addEventListener('click', function () {
                closeMenu();
                updateScrollUI();
            });
        });
    }

    // Smooth scroll for every in-page link, closing the mobile menu.
    document.querySelectorAll('a[data-nav]').forEach(function (link) {
        link.addEventListener('click', function (e) {
            const id = link.getAttribute('href');
            const target = document.querySelector(id);
            if (!target) return;

            e.preventDefault();
            closeMenu();
            target.scrollIntoView({ behavior: scrollBehavior });

            try {
                history.replaceState(null, '', id);
            } catch (err) { /* file:// blocks this */ }
        });
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && navMenuEl && navMenuEl.classList.contains('is-open')) {
            closeMenu();
            if (toggle) toggle.focus();
            updateScrollUI();
        }
    });
}


/* ---------- Back to top ---------- */

function initBackToTop() {
    const btn = document.getElementById('toTop');
    if (!btn) return;

    btn.addEventListener('click', function () {
        window.scrollTo({ top: 0, behavior: scrollBehavior });
    });
}


/* ---------- Boot ---------- */

document.addEventListener('DOMContentLoaded', function () {
    let saved = null;
    try {
        saved = localStorage.getItem('theme');
    } catch (e) { /* storage unavailable */ }

    const isNight = saved === 'night';
    const toggle = document.querySelector('.switch input');
    if (toggle) toggle.checked = isNight;
    applyMode(isNight);

    document.querySelectorAll('[data-marquee]').forEach(setupMarquee);

    initNav();
    initFadeIn();
    initLazyVideos();
    initSlideKeys();
    initSlideSwipe();
    initBackToTop();
    showSlides(slideIndex);
    updateScrollUI();
});
