/* ============================================================
   Code rain - the home hero's backdrop
   Columns spell out real tokens from the stack (C#, SQL, React,
   Django, git ...) instead of random glyphs. Colours come from
   CSS custom properties, so day and night restyle it.
   Runs at ~24 fps, only while the hero is on screen and the tab is
   visible; reduced motion gets a single still frame.
   ============================================================ */

(function () {
    const canvas = document.getElementById('codeRain');
    if (!canvas || !canvas.getContext) return;

    const hero = canvas.closest('.hero') || canvas.parentElement;
    const ctx = canvas.getContext('2d');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const TOKENS = [
        'async', 'await', 'const', '=>', '{ }', 'public', 'class', 'void', 'return',
        'SELECT', 'JOIN', 'WHERE', 'null', 'true', 'git push', 'npm run', 'dotnet',
        'C#', '.NET', 'React', 'Django', 'SQL', 'Azure', '0101', '1001', '</>',
        '[ ]', '();', '&&', '||', '!=', '===', 'int', 'var', 'let', 'def', 'import',
        'try', 'catch', 'new', 'this', 'useState', 'Task<T>', 'LINQ', 'REST', 'JSON',
        'HTTP 200', 'POST', 'Docker', 'CI/CD', 'index', 'commit', 'merge'
    ];

    const FRAME = 1000 / 24;

    let width = 0;
    let height = 0;
    let cell = 16;
    let columns = [];
    let colors = { head: '#cfffd0', trail: 'rgba(120, 220, 120, 0.3)', fade: 'rgba(5, 8, 13, 0.16)', bg: '#05080d' };
    let visible = true;
    let running = false;
    let last = 0;

    function readColors() {
        const css = getComputedStyle(document.body);
        const get = function (name, fallback) {
            const value = css.getPropertyValue(name).trim();
            return value || fallback;
        };
        colors = {
            head: get('--rain-head', colors.head),
            trail: get('--rain-trail', colors.trail),
            fade: get('--rain-fade', colors.fade),
            bg: get('--bg', colors.bg)
        };
    }

    function pick() {
        return TOKENS[Math.floor(Math.random() * TOKENS.length)];
    }

    function makeColumn(rows, scattered) {
        return {
            y: scattered ? -Math.floor(Math.random() * rows * 1.2) : -Math.floor(Math.random() * 24),
            word: pick(),
            i: 0,
            slow: Math.random() < 0.4,
            active: Math.random() < 0.62
        };
    }

    function paintBackground() {
        ctx.fillStyle = colors.bg;
        ctx.fillRect(0, 0, width, height);
    }

    function resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = hero.clientWidth;
        height = hero.clientHeight;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        cell = width < 600 ? 14 : 17;
        const count = Math.ceil(width / cell);
        const rows = Math.ceil(height / cell);
        columns = [];
        for (let c = 0; c < count; c += 1) columns.push(makeColumn(rows, true));

        ctx.font = '500 ' + (cell - 3) + 'px "JetBrains Mono", ui-monospace, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        paintBackground();
        if (still) drawStill();
    }

    function step() {
        // Fade the previous frame towards the background: that is the trail.
        ctx.fillStyle = colors.fade;
        ctx.fillRect(0, 0, width, height);

        const rows = Math.ceil(height / cell);

        columns.forEach(function (col, c) {
            if (!col.active) {
                if (Math.random() < 0.002) col.active = true;
                return;
            }
            if (col.slow && Math.random() < 0.5) return;

            const x = c * cell + cell / 2;
            const ch = col.word.charAt(col.i % col.word.length);

            if (col.y >= 0) {
                // Settle the old head into the trail colour, then draw the new head.
                if (col.y > 0) {
                    const prev = col.word.charAt((col.i - 1 + col.word.length) % col.word.length);
                    ctx.fillStyle = colors.trail;
                    ctx.fillText(prev, x, (col.y - 1) * cell);
                }
                ctx.fillStyle = colors.head;
                ctx.fillText(ch, x, col.y * cell);
            }

            col.y += 1;
            col.i += 1;
            if (col.i % col.word.length === 0 && Math.random() < 0.5) {
                col.word = pick();
                col.i = 0;
            }

            if (col.y > rows && Math.random() < 0.04) {
                columns[c] = makeColumn(rows, false);
            }
        });
    }

    function drawStill() {
        paintBackground();
        const rows = Math.ceil(height / cell);
        ctx.fillStyle = colors.trail;
        columns.forEach(function (col, c) {
            if (!col.active) return;
            const len = 4 + Math.floor(Math.random() * 10);
            const top = Math.floor(Math.random() * rows);
            for (let r = 0; r < len; r += 1) {
                ctx.fillText(col.word.charAt(r % col.word.length), c * cell + cell / 2, (top + r) * cell);
            }
        });
    }

    function loop(now) {
        if (!running) return;
        if (now - last >= FRAME) {
            last = now;
            step();
        }
        requestAnimationFrame(loop);
    }

    function update() {
        const should = !still && visible && !document.hidden;
        if (should && !running) {
            running = true;
            requestAnimationFrame(loop);
        } else if (!should) {
            running = false;
        }
    }

    function init() {
        readColors();
        resize();

        if ('IntersectionObserver' in window) {
            new IntersectionObserver(function (entries) {
                visible = entries[0].isIntersecting;
                update();
            }, { threshold: 0 }).observe(hero);
        }

        document.addEventListener('visibilitychange', update);

        let resizeTimer = null;
        window.addEventListener('resize', function () {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(resize, 150);
        });

        document.addEventListener('themechange', function () {
            readColors();
            paintBackground();
            if (still) drawStill();
        });

        // The mono font may arrive after the first frame.
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(function () {
                ctx.font = '500 ' + (cell - 3) + 'px "JetBrains Mono", ui-monospace, Menlo, monospace';
                if (still) drawStill();
            });
        }

        update();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
