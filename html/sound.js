/* ============================================================
   Sound toggle
   Off until the visitor turns it on; the choice is remembered.
   The page picks what plays with <body data-sound="...">:
     classical - the design page: Boccherini's Minuet by day and
                 Chopin's Nocturne in E-flat at night, cross-fading
                 when the theme changes (audio/minuet.mp3,
                 audio/nocturne.m4a)
     synth     - a quiet ambient pad generated in code (home page),
                 so it costs no download at all.
   Everything runs through one Web Audio graph, which is what makes
   the fades work on iPhone too (iOS ignores <audio>.volume).
   ============================================================ */

(function () {
    const button = document.getElementById('soundToggle');
    if (!button) return;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
        button.disabled = true;
        button.setAttribute('aria-label', 'Sound is not supported in this browser');
        return;
    }

    const kind = document.body.dataset.sound === 'classical' ? 'classical' : 'synth';
    const LEVEL = kind === 'classical' ? 0.55 : 0.7;

    // Each recording opens with a little silence, skipped on every loop.
    const TRACKS = {
        // A 1915 78 rpm transfer: needle noise to ~1.3 s, last chord ~179.6 s, faded out by 183 s.
        minuet:   { src: 'audio/minuet.mp3',   start: 1.2, tail: 2.4, end: 182, key: 'minuetAt' },
        // The playing ends at ~260 s; the file runs on in silence to 271 s, so the loop ends early.
        nocturne: { src: 'audio/nocturne.m4a', start: 1.0, tail: 3.0, end: 262, key: 'nocturneAt' }
    };

    let ctx = null;
    let master = null;
    let engine = null;
    let enabled = false;
    let waiting = false;     // on, but the browser wants a click first
    let suspendTimer = null;

    function readPref() {
        try { return localStorage.getItem('sound') === 'on'; } catch (e) { return false; }
    }

    function savePref(on) {
        try { localStorage.setItem('sound', on ? 'on' : 'off'); } catch (e) { /* storage unavailable */ }
    }

    function render() {
        const label = !enabled
            ? 'Turn sound on'
            : waiting ? 'Sound is on: click anywhere on the page to start it' : 'Turn sound off';
        button.classList.toggle('is-on', enabled);
        button.classList.toggle('is-waiting', enabled && waiting);
        button.setAttribute('aria-pressed', enabled ? 'true' : 'false');
        button.setAttribute('aria-label', label);
        button.title = label;
    }

    function setup() {
        if (ctx) return;
        ctx = new AudioCtx();
        master = ctx.createGain();
        master.gain.value = 0;
        master.connect(ctx.destination);
        engine = kind === 'classical' ? createGallery(ctx, master) : createSynth(ctx, master);

        ctx.addEventListener('statechange', function () {
            if (enabled && ctx.state === 'running' && waiting) {
                waiting = false;
                render();
                begin();
            }
        });
    }

    function fadeTo(value, seconds) {
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(master.gain.value, now);
        master.gain.linearRampToValueAtTime(value, now + seconds);
    }

    function begin() {
        clearTimeout(suspendTimer);
        engine.play();
        fadeTo(LEVEL, kind === 'classical' ? 2.2 : 3);
    }

    function start() {
        setup();
        // resume() only succeeds once the visitor has interacted with
        // the page, so don't wait on it: check the state shortly after.
        const resumed = ctx.resume();
        if (resumed && resumed.catch) resumed.catch(function () {});
        setTimeout(function () {
            if (!enabled) return;
            if (ctx.state === 'running') {
                waiting = false;
                render();
                begin();
            } else {
                waiting = true;
                render();
            }
        }, 160);
    }

    function stop(seconds) {
        if (!ctx) return;
        fadeTo(0, seconds);
        clearTimeout(suspendTimer);
        suspendTimer = setTimeout(function () {
            engine.pause();
            ctx.suspend();
        }, seconds * 1000 + 60);
    }

    // While waiting for permission, the first click or key anywhere starts it.
    function onFirstGesture(event) {
        if (!enabled || !waiting || !ctx) return;
        if (event.target && event.target.closest && event.target.closest('#soundToggle')) return;
        ctx.resume();
    }

    ['pointerdown', 'keydown', 'touchend'].forEach(function (type) {
        document.addEventListener(type, onFirstGesture, true);
    });

    button.addEventListener('click', function () {
        if (enabled && waiting) {
            // The click itself is the permission the browser wanted.
            ctx.resume();
            return;
        }
        enabled = !enabled;
        savePref(enabled);
        render();
        if (enabled) {
            start();
        } else {
            waiting = false;
            render();
            stop(0.5);
        }
    });

    // Quiet while the tab is in the background.
    document.addEventListener('visibilitychange', function () {
        if (!enabled || !ctx || waiting) return;
        if (document.hidden) {
            stop(0.3);
        } else {
            ctx.resume().then(begin, function () {});
        }
    });

    // Fade out before following a link to the other page, instead of
    // the music cutting off mid-note.
    document.addEventListener('click', function (event) {
        if (!enabled || waiting || !ctx || ctx.state !== 'running') return;
        if (event.defaultPrevented || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

        const link = event.target.closest && event.target.closest('a[href]');
        if (!link || link.target || link.hasAttribute('download')) return;

        const url = new URL(link.href, location.href);
        if (url.origin !== location.origin) return;
        if (url.pathname === location.pathname && url.hash) return;   // same-page jump

        event.preventDefault();
        if (engine.remember) engine.remember();
        fadeTo(0, 0.35);
        setTimeout(function () { location.href = url.href; }, 360);
    });

    window.addEventListener('pagehide', function () {
        if (engine && engine.remember) engine.remember();
    });

    enabled = readPref();
    render();
    if (enabled) start();


    /* ---------- Classical: minuet by day, nocturne by night ---------- */

    function createGallery(ctx, out) {
        const isNight = function () { return document.body.classList.contains('night-mode'); };
        const day = createRecording(ctx, out, TRACKS.minuet);
        const night = createRecording(ctx, out, TRACKS.nocturne);
        let current = isNight() ? night : day;
        let playing = false;

        day.setLevel(current === day ? 1 : 0, 0);
        night.setLevel(current === night ? 1 : 0, 0);

        // Hand over from one piece to the other as slowly as the page
        // itself changes colour.
        function switchTo(next) {
            if (next === current) return;
            const prev = current;
            current = next;
            if (!playing) {
                prev.setLevel(0, 0);
                next.setLevel(1, 0);
                return;
            }
            prev.setLevel(0, 2.2);
            prev.pauseAfter(2.3);
            next.setLevel(0, 0);
            next.play();
            next.setLevel(1, 2.6);
        }

        document.addEventListener('themechange', function (event) {
            switchTo(event.detail && event.detail.night && !night.broken ? night : day);
        });

        // If the night recording can't be loaded, stay with the minuet.
        night.onBroken = function () {
            if (current === night) switchTo(day);
        };

        return {
            play: function () {
                playing = true;
                if (current.broken) current = day;
                current.cancelPause();
                current.play();
            },
            pause: function () {
                playing = false;
                day.pause();
                night.pause();
            },
            remember: function () {
                day.remember();
                night.remember();
            }
        };
    }

    /* One recording, looped without the gap. Nothing is downloaded until
       it is first played, so the nocturne costs nothing in daytime. */
    function createRecording(ctx, out, track) {
        const audio = new Audio();
        audio.preload = 'auto';

        const source = ctx.createMediaElementSource(audio);
        const loopGain = ctx.createGain();   // dips at the loop point
        const level = ctx.createGain();      // day/night cross-fade
        source.connect(loopGain);
        loopGain.connect(level);
        level.connect(out);

        let loaded = false;
        let looping = false;
        let pauseTimer = null;

        // Returning to the page picks the piece up where it was left.
        let resumeAt = track.start;
        try {
            const saved = parseFloat(sessionStorage.getItem(track.key));
            if (saved > track.start) resumeAt = saved;
        } catch (e) { /* storage unavailable */ }

        const api = {
            broken: false,
            onBroken: null,
            play: function () {
                if (api.broken) return;
                if (!loaded) {
                    loaded = true;
                    audio.src = track.src;
                }
                const played = audio.play();
                if (played && played.catch) played.catch(function () {});
            },
            pause: function () {
                clearTimeout(pauseTimer);
                audio.pause();
            },
            pauseAfter: function (seconds) {
                clearTimeout(pauseTimer);
                pauseTimer = setTimeout(function () { audio.pause(); }, seconds * 1000);
            },
            cancelPause: function () { clearTimeout(pauseTimer); },
            setLevel: function (value, seconds) {
                const now = ctx.currentTime;
                level.gain.cancelScheduledValues(now);
                if (!seconds) {
                    level.gain.setValueAtTime(value, now);
                    return;
                }
                level.gain.setValueAtTime(level.gain.value, now);
                level.gain.linearRampToValueAtTime(value, now + seconds);
            },
            remember: function () {
                if (!loaded || !audio.currentTime) return;
                try { sessionStorage.setItem(track.key, String(audio.currentTime)); } catch (e) { /* ignore */ }
            }
        };

        audio.addEventListener('error', function () {
            if (!loaded || api.broken) return;
            api.broken = true;
            if (api.onBroken) api.onBroken();
        });

        audio.addEventListener('loadedmetadata', function () {
            try { audio.currentTime = resumeAt; } catch (e) { /* not seekable yet */ }
        }, { once: true });

        audio.addEventListener('timeupdate', function () {
            if (looping || !audio.duration) return;
            const end = Math.min(track.end || Infinity, audio.duration);
            if (audio.currentTime < end - track.tail) return;

            looping = true;
            const now = ctx.currentTime;
            loopGain.gain.cancelScheduledValues(now);
            loopGain.gain.setValueAtTime(loopGain.gain.value, now);
            loopGain.gain.linearRampToValueAtTime(0, now + track.tail - 0.4);

            setTimeout(function () {
                audio.currentTime = track.start;
                const t = ctx.currentTime;
                loopGain.gain.cancelScheduledValues(t);
                loopGain.gain.setValueAtTime(0, t);
                loopGain.gain.linearRampToValueAtTime(1, t + 1.4);
                looping = false;
            }, (track.tail - 0.3) * 1000);
        });

        audio.addEventListener('ended', function () {
            audio.currentTime = track.start;
            audio.play().catch(function () {});
        });

        return api;
    }


    /* ---------- Synth: an ambient pad with soft "data" chimes ---------- */

    function createSynth(ctx, out) {
        const bus = ctx.createGain();
        bus.gain.value = 1;
        bus.connect(out);

        // Warm, filtered pad whose brightness breathes slowly.
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 760;
        filter.Q.value = 0.6;

        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.05;
        const lfoDepth = ctx.createGain();
        lfoDepth.gain.value = 320;
        lfo.connect(lfoDepth);
        lfoDepth.connect(filter.frequency);

        const padLevel = ctx.createGain();
        padLevel.gain.value = 0.045;
        filter.connect(padLevel);
        padLevel.connect(bus);

        // Echo for the chimes.
        const delay = ctx.createDelay(1.5);
        delay.delayTime.value = 0.42;
        const feedback = ctx.createGain();
        feedback.gain.value = 0.38;
        const echoTone = ctx.createBiquadFilter();
        echoTone.type = 'lowpass';
        echoTone.frequency.value = 2600;
        delay.connect(echoTone);
        echoTone.connect(feedback);
        feedback.connect(delay);
        echoTone.connect(bus);

        const hz = function (midi) { return 440 * Math.pow(2, (midi - 69) / 12); };

        // Am9 - Fmaj7 - Cmaj7 - G6, a slow loop with no tension in it.
        const chords = [
            [45, 52, 59, 60, 64],
            [41, 48, 55, 57, 64],
            [36, 48, 55, 59, 64],
            [43, 50, 55, 59, 64]
        ];
        const voices = chords[0].map(function (note) {
            const pair = [
                { type: 'sawtooth', detune: -7, level: 0.55 },
                { type: 'triangle', detune: 6, level: 0.9 }
            ].map(function (spec) {
                const osc = ctx.createOscillator();
                osc.type = spec.type;
                osc.frequency.value = hz(note);
                osc.detune.value = spec.detune;
                const level = ctx.createGain();
                level.gain.value = spec.level / chords[0].length;
                osc.connect(level);
                level.connect(filter);
                return osc;
            });
            return pair;
        });

        let started = false;
        let chordIndex = 0;
        let chordTimer = null;
        let chimeTimer = null;

        function nextChord() {
            chordIndex = (chordIndex + 1) % chords.length;
            const t = ctx.currentTime;
            chords[chordIndex].forEach(function (note, i) {
                voices[i].forEach(function (osc) {
                    osc.frequency.setTargetAtTime(hz(note), t, 1.2);
                });
            });
            chordTimer = setTimeout(nextChord, 9000);
        }

        const scale = [69, 72, 74, 76, 79, 81, 84, 86];

        function chime() {
            const t = ctx.currentTime + 0.02;
            const osc = ctx.createOscillator();
            osc.type = Math.random() < 0.7 ? 'sine' : 'triangle';
            osc.frequency.value = hz(scale[Math.floor(Math.random() * scale.length)]);
            const env = ctx.createGain();
            env.gain.setValueAtTime(0.0001, t);
            env.gain.exponentialRampToValueAtTime(0.05, t + 0.012);
            env.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
            osc.connect(env);
            env.connect(delay);
            env.connect(bus);
            osc.start(t);
            osc.stop(t + 1);
            chimeTimer = setTimeout(chime, 900 + Math.random() * 2600);
        }

        return {
            play: function () {
                if (!started) {
                    started = true;
                    lfo.start();
                    voices.forEach(function (pair) { pair.forEach(function (osc) { osc.start(); }); });
                }
                clearTimeout(chordTimer);
                clearTimeout(chimeTimer);
                chordTimer = setTimeout(nextChord, 9000);
                chimeTimer = setTimeout(chime, 1200);
            },
            pause: function () {
                clearTimeout(chordTimer);
                clearTimeout(chimeTimer);
            }
        };
    }
})();
