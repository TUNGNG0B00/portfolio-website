/* ============================================================
   Design page - The Starry Night for the night theme
   The painting is only fetched when it can be needed: straight away
   if the page opens at night, otherwise once the page is idle (so a
   switch to night is already loaded), or at the latest on the switch.
   ============================================================ */

(function () {
    const starry = document.querySelector('.art-starry');
    if (!starry || !starry.dataset.src) return;

    function load() {
        if (starry.getAttribute('src')) return;
        starry.addEventListener('load', function () {
            starry.classList.add('is-loaded');
        }, { once: true });
        starry.src = starry.dataset.src;
    }

    if (document.body.classList.contains('night-mode')) {
        load();
    } else {
        window.addEventListener('load', function () {
            if ('requestIdleCallback' in window) {
                requestIdleCallback(load, { timeout: 4000 });
            } else {
                setTimeout(load, 2500);
            }
        }, { once: true });
    }

    document.addEventListener('themechange', function (event) {
        if (event.detail && event.detail.night) load();
    });
})();


/* ============================================================
   Design page - full-size image viewer
   Every .shot button opens the lightbox. Arrows move within the
   same data-group (one project), Esc or a backdrop click closes.
   ============================================================ */

(function () {
    const box = document.getElementById('lightbox');
    const img = document.getElementById('lightboxImg');
    const caption = document.getElementById('lightboxCaption');
    if (!box || !img) return;

    let group = [];
    let index = 0;
    let opener = null;

    function show(i) {
        index = (i + group.length) % group.length;
        const shot = group[index];
        const thumb = shot.querySelector('img');
        img.src = thumb.currentSrc || thumb.src;
        img.alt = thumb.alt;
        caption.textContent = shot.dataset.caption || '';
        const multi = group.length > 1;
        box.querySelector('[data-lb="prev"]').hidden = !multi;
        box.querySelector('[data-lb="next"]').hidden = !multi;
    }

    function open(shot) {
        group = Array.from(document.querySelectorAll('.shot[data-group="' + shot.dataset.group + '"]'));
        opener = shot;
        show(group.indexOf(shot));
        box.hidden = false;
        box.classList.add('is-open');
        document.body.classList.add('lightbox-open');
        box.querySelector('[data-lb="close"]').focus();
    }

    function close() {
        box.classList.remove('is-open');
        box.hidden = true;
        document.body.classList.remove('lightbox-open');
        img.src = '';
        if (opener) opener.focus();
    }

    document.querySelectorAll('.shot').forEach(function (shot) {
        shot.addEventListener('click', function () { open(shot); });
    });

    box.addEventListener('click', function (e) {
        const action = e.target.closest('[data-lb]');
        if (action) {
            const which = action.dataset.lb;
            if (which === 'close') close();
            if (which === 'prev') show(index - 1);
            if (which === 'next') show(index + 1);
            return;
        }
        // Clicking the dark backdrop, not the picture, closes it.
        if (e.target === box) close();
    });

    document.addEventListener('keydown', function (e) {
        if (!box.classList.contains('is-open')) return;
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        if (e.key === 'ArrowLeft' && group.length > 1) { e.preventDefault(); show(index - 1); }
        if (e.key === 'ArrowRight' && group.length > 1) { e.preventDefault(); show(index + 1); }
        // Keep focus inside the viewer.
        if (e.key === 'Tab') {
            const buttons = Array.from(box.querySelectorAll('button:not([hidden])'));
            const first = buttons[0];
            const last = buttons[buttons.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
    });
})();
