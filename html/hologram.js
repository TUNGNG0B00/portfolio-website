/* ============================================================
   Hologram - the home hero's centrepiece (three.js)
   A projected globe of light: a point cloud with latitude and
   meridian lines, a wireframe core, two orbits carrying data
   packets, a marker over Halifax, and the projector it rises from.

   - three.js is fetched only after the page is idle, and only if
     WebGL works, so it never delays the first paint. If anything
     fails, the CSS rings already in #holoStage simply stay.
   - Renders only while the hero is on screen and the tab visible.
   - Reduced motion: one still frame, no spin, no glitch.
   - Night: additive cyan glow. Day: a teal "blueprint" drawn with
     normal blending, so it reads on the pale background.
   ============================================================ */

const stage = document.getElementById('holoStage');

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/';

const PALETTE = {
    night: { main: 0x7cf5ff, accent: 0xc6f432, intensity: 1.25, additive: true },
    day:   { main: 0x0a6b78, accent: 0x5a7a00, intensity: 1.35, additive: false }
};

function webglWorks() {
    try {
        const c = document.createElement('canvas');
        return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) {
        return false;
    }
}

async function loadThree() {
    try {
        return await import(THREE_URL + 'three.module.min.js');
    } catch (e) {
        return await import(THREE_URL + 'three.module.js');
    }
}

/* ---------- Shaders ---------- */

const POINT_VS = /* glsl */ `
    uniform float uSize;
    uniform float uPixelRatio;
    attribute float aRand;
    varying float vFacing;
    varying float vY;
    varying float vRand;
    void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec3 dir = normalize(mat3(modelMatrix) * position + 1e-5);
        vFacing = dot(dir, normalize(cameraPosition - world.xyz));
        vY = world.y;
        vRand = aRand;
        vec4 mv = viewMatrix * world;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uPixelRatio * (0.7 + 0.6 * aRand) * (6.0 / -mv.z);
    }
`;

const POINT_FS = /* glsl */ `
    uniform vec3 uColor;
    uniform float uTime;
    uniform float uFlicker;
    uniform float uIntensity;
    uniform float uAlpha;
    uniform float uFacingFade;
    varying float vFacing;
    varying float vY;
    varying float vRand;
    void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float core = smoothstep(0.5, 0.05, d);
        float front = mix(1.0 - uFacingFade, 1.0, smoothstep(-0.35, 0.55, vFacing));
        float scan = 0.7 + 0.3 * sin(vY * 34.0 - uTime * 3.0);
        float twinkle = 0.65 + 0.35 * sin(uTime * (1.2 + vRand * 2.8) + vRand * 37.0);
        gl_FragColor = vec4(uColor, core * front * scan * twinkle * uFlicker * uIntensity * uAlpha);
    }
`;

const LINE_VS = /* glsl */ `
    varying float vFacing;
    varying float vY;
    void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec3 dir = normalize(mat3(modelMatrix) * position + 1e-5);
        vFacing = dot(dir, normalize(cameraPosition - world.xyz));
        vY = world.y;
        gl_Position = projectionMatrix * viewMatrix * world;
    }
`;

const LINE_FS = /* glsl */ `
    uniform vec3 uColor;
    uniform float uTime;
    uniform float uFlicker;
    uniform float uIntensity;
    uniform float uAlpha;
    uniform float uFacingFade;
    varying float vFacing;
    varying float vY;
    void main() {
        float front = mix(1.0 - uFacingFade, 1.0, smoothstep(-0.35, 0.55, vFacing));
        float scan = 0.75 + 0.25 * sin(vY * 34.0 - uTime * 3.0);
        gl_FragColor = vec4(uColor, uAlpha * front * scan * uFlicker * uIntensity);
    }
`;

const BEAM_VS = /* glsl */ `
    varying vec2 vUv;
    varying float vY;
    void main() {
        vUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vY = world.y;
        gl_Position = projectionMatrix * viewMatrix * world;
    }
`;

const BEAM_FS = /* glsl */ `
    uniform vec3 uColor;
    uniform float uTime;
    uniform float uFlicker;
    uniform float uIntensity;
    uniform float uAlpha;
    varying vec2 vUv;
    varying float vY;
    void main() {
        float rise = pow(1.0 - vUv.y, 1.5);
        float streak = 0.7 + 0.3 * sin(vUv.x * 140.0 + uTime * 1.4);
        float scan = 0.8 + 0.2 * sin(vY * 34.0 - uTime * 3.0);
        gl_FragColor = vec4(uColor, uAlpha * rise * streak * scan * uFlicker * uIntensity);
    }
`;

/* ---------- Scene ---------- */

async function boot() {
    const THREE = await loadThree();

    // Shader colours are written as-is, so keep hex values exact.
    THREE.ColorManagement.enabled = false;

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const small = Math.min(window.innerWidth, window.innerHeight) < 600;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    const pixelRatio = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75);
    renderer.setPixelRatio(pixelRatio);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = 'holo-canvas';
    stage.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);

    const shared = {
        uTime: { value: 0 },
        uFlicker: { value: 1 },
        uIntensity: { value: 1 },
        uPixelRatio: { value: pixelRatio }
    };
    const mainColor = new THREE.Color();
    const accentColor = new THREE.Color();
    const materials = [];

    function material(kind, color, alpha, facingFade, size) {
        const shaders = {
            points: [POINT_VS, POINT_FS],
            lines: [LINE_VS, LINE_FS],
            beam: [BEAM_VS, BEAM_FS]
        }[kind];
        const m = new THREE.ShaderMaterial({
            uniforms: {
                uTime: shared.uTime,
                uFlicker: shared.uFlicker,
                uIntensity: shared.uIntensity,
                uPixelRatio: shared.uPixelRatio,
                uColor: { value: color },
                uAlpha: { value: alpha },
                uFacingFade: { value: facingFade || 0 },
                uSize: { value: size || 1 }
            },
            vertexShader: shaders[0],
            fragmentShader: shaders[1],
            transparent: true,
            depthWrite: false,
            depthTest: false,
            blending: THREE.AdditiveBlending,
            side: kind === 'beam' ? THREE.DoubleSide : THREE.FrontSide
        });
        materials.push(m);
        return m;
    }

    function pointsGeometry(positions) {
        const geo = new THREE.BufferGeometry();
        const rand = new Float32Array(positions.length / 3);
        for (let i = 0; i < rand.length; i += 1) rand[i] = Math.random();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 1));
        return geo;
    }

    function ring(radius, segments, y) {
        const pts = [];
        for (let i = 0; i < segments; i += 1) {
            const a = (i / segments) * Math.PI * 2;
            pts.push(new THREE.Vector3(Math.cos(a) * radius, y || 0, Math.sin(a) * radius));
        }
        return new THREE.BufferGeometry().setFromPoints(pts);
    }

    function segments(pairs) {
        return new THREE.BufferGeometry().setFromPoints(pairs);
    }

    // rig: follows the pointer. tilt: the globe's axial tilt. spin: rotates.
    const rig = new THREE.Group();
    scene.add(rig);

    const tilt = new THREE.Group();
    tilt.position.y = 0.15;
    tilt.rotation.z = 0.36;
    rig.add(tilt);

    const spin = new THREE.Group();
    tilt.add(spin);

    // --- Globe: a Fibonacci point cloud ---
    const count = small ? 950 : 1700;
    const golden = Math.PI * (3 - Math.sqrt(5));
    const globePos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
        const y = 1 - (i / (count - 1)) * 2;
        const r = Math.sqrt(1 - y * y);
        const a = golden * i;
        globePos[i * 3] = Math.cos(a) * r;
        globePos[i * 3 + 1] = y;
        globePos[i * 3 + 2] = Math.sin(a) * r;
    }
    spin.add(new THREE.Points(pointsGeometry(globePos), material('points', mainColor, 0.95, 0.82, 2.6)));

    // --- Latitude and meridian lines ---
    const gridPairs = [];
    const STEPS = 96;
    [-60, -30, 0, 30, 60].forEach(function (lat) {
        const phi = (lat * Math.PI) / 180;
        const r = Math.cos(phi);
        const y = Math.sin(phi);
        for (let i = 0; i < STEPS; i += 1) {
            const a1 = (i / STEPS) * Math.PI * 2;
            const a2 = ((i + 1) / STEPS) * Math.PI * 2;
            gridPairs.push(
                new THREE.Vector3(Math.cos(a1) * r, y, Math.sin(a1) * r),
                new THREE.Vector3(Math.cos(a2) * r, y, Math.sin(a2) * r)
            );
        }
    });
    for (let k = 0; k < 6; k += 1) {
        const m = (k / 6) * Math.PI;
        for (let i = 0; i < STEPS; i += 1) {
            const t1 = (i / STEPS) * Math.PI * 2;
            const t2 = ((i + 1) / STEPS) * Math.PI * 2;
            gridPairs.push(
                new THREE.Vector3(Math.cos(t1) * Math.cos(m), Math.sin(t1), Math.cos(t1) * Math.sin(m)),
                new THREE.Vector3(Math.cos(t2) * Math.cos(m), Math.sin(t2), Math.cos(t2) * Math.sin(m))
            );
        }
    }
    spin.add(new THREE.LineSegments(segments(gridPairs), material('lines', mainColor, 0.2, 0.85)));

    // --- Wireframe core, turning against the globe ---
    const core = new THREE.LineSegments(
        new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(0.42, 1)),
        material('lines', mainColor, 0.55, 0.5)
    );
    tilt.add(core);

    // --- Halifax marker ---
    function onGlobe(lat, lon, r) {
        const phi = ((90 - lat) * Math.PI) / 180;
        const theta = ((lon + 180) * Math.PI) / 180;
        return new THREE.Vector3(
            -r * Math.sin(phi) * Math.cos(theta),
            r * Math.cos(phi),
            r * Math.sin(phi) * Math.sin(theta)
        );
    }

    const HFX = [44.65, -63.57];
    const surface = onGlobe(HFX[0], HFX[1], 1.0);
    const tip = onGlobe(HFX[0], HFX[1], 1.3);

    spin.add(new THREE.LineSegments(segments([surface, tip]), material('lines', accentColor, 0.95, 0)));
    spin.add(new THREE.Points(pointsGeometry(new Float32Array([tip.x, tip.y, tip.z])), material('points', accentColor, 1, 0, 9)));

    const pulseMaterial = material('lines', accentColor, 1, 0);
    const pulse = new THREE.LineLoop(ring(1, 48), pulseMaterial);
    pulse.position.copy(surface);
    pulse.lookAt(surface.clone().multiplyScalar(2));
    pulse.rotateX(Math.PI / 2);   // ring() lies in XZ; stand it on the surface
    spin.add(pulse);

    // Start with Halifax turned towards the viewer.
    spin.rotation.y = Math.atan2(-surface.x, surface.z);

    // --- Orbits with data packets ---
    const orbits = [
        { radius: 1.42, tiltX: 1.15, tiltZ: 0.3, speed: 0.55, packets: 3 },
        { radius: 1.62, tiltX: 1.9, tiltZ: -0.45, speed: -0.38, packets: 2 }
    ].map(function (o) {
        const group = new THREE.Group();
        group.rotation.x = o.tiltX;
        group.rotation.z = o.tiltZ;
        tilt.add(group);
        group.add(new THREE.LineLoop(ring(o.radius, 160), material('lines', mainColor, 0.32, 0)));
        const positions = new Float32Array(o.packets * 3);
        const geo = pointsGeometry(positions);
        group.add(new THREE.Points(geo, material('points', accentColor, 1, 0, 6.5)));
        return { def: o, geo: geo, phase: Math.random() * Math.PI * 2 };
    });

    // --- The projector: pad rings, a turning dashed ring, ticks, and the beam ---
    const BASE_Y = -1.55;
    const base = new THREE.Group();
    base.position.y = BASE_Y;
    rig.add(base);

    [0.32, 0.72, 1.12].forEach(function (r, i) {
        base.add(new THREE.LineLoop(ring(r, 120), material('lines', mainColor, i === 0 ? 0.8 : 0.42, 0)));
    });

    const dashPairs = [];
    const DASHES = 14;
    for (let i = 0; i < DASHES; i += 1) {
        const start = (i / DASHES) * Math.PI * 2;
        const end = start + (Math.PI * 2) / DASHES * 0.55;
        for (let s = 0; s < 8; s += 1) {
            const a1 = start + ((end - start) * s) / 8;
            const a2 = start + ((end - start) * (s + 1)) / 8;
            dashPairs.push(
                new THREE.Vector3(Math.cos(a1) * 0.92, 0, Math.sin(a1) * 0.92),
                new THREE.Vector3(Math.cos(a2) * 0.92, 0, Math.sin(a2) * 0.92)
            );
        }
    }
    const dashRing = new THREE.LineSegments(segments(dashPairs), material('lines', accentColor, 0.7, 0));
    base.add(dashRing);

    const tickPairs = [];
    for (let i = 0; i < 72; i += 1) {
        const a = (i / 72) * Math.PI * 2;
        const inner = i % 6 === 0 ? 1.22 : 1.27;
        tickPairs.push(
            new THREE.Vector3(Math.cos(a) * inner, 0, Math.sin(a) * inner),
            new THREE.Vector3(Math.cos(a) * 1.34, 0, Math.sin(a) * 1.34)
        );
    }
    const ticks = new THREE.LineSegments(segments(tickPairs), material('lines', mainColor, 0.5, 0));
    base.add(ticks);

    const BEAM_H = 1.75;
    const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(1.2, 0.2, BEAM_H, 72, 1, true),
        material('beam', mainColor, 0.17, 0)
    );
    beam.position.y = BASE_Y + BEAM_H / 2;
    rig.add(beam);

    /* ---------- Theme ---------- */

    function applyTheme() {
        const night = document.body.classList.contains('night-mode');
        const p = night ? PALETTE.night : PALETTE.day;
        mainColor.setHex(p.main);
        accentColor.setHex(p.accent);
        shared.uIntensity.value = p.intensity;
        const blending = p.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
        materials.forEach(function (m) {
            if (m.blending !== blending) {
                m.blending = blending;
                m.needsUpdate = true;
            }
        });
    }
    applyTheme();

    /* ---------- Size ---------- */

    function fit() {
        const w = stage.clientWidth;
        const h = stage.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        const half = Math.tan((camera.fov * Math.PI) / 360);
        const needH = 3.6 / (2 * half);
        const needW = 3.5 / (2 * half * camera.aspect);
        const d = Math.max(needH, needW);
        camera.position.set(0, d * 0.09, d);
        camera.lookAt(0, -0.05, 0);
        camera.updateProjectionMatrix();
    }
    fit();

    /* ---------- Motion ---------- */

    let pointerX = 0;
    let pointerY = 0;
    window.addEventListener('pointermove', function (e) {
        pointerX = (e.clientX / window.innerWidth - 0.5) * 0.5;
        pointerY = (e.clientY / window.innerHeight - 0.5) * 0.22;
    }, { passive: true });

    let time = 0;
    let nextGlitch = 3 + Math.random() * 4;
    let glitchUntil = 0;

    function update(dt) {
        time += dt;
        shared.uTime.value = time;

        spin.rotation.y += dt * 0.16;
        core.rotation.y -= dt * 0.35;
        core.rotation.x += dt * 0.12;
        dashRing.rotation.y += dt * 0.25;
        ticks.rotation.y -= dt * 0.05;

        orbits.forEach(function (o) {
            const arr = o.geo.attributes.position.array;
            for (let i = 0; i < o.def.packets; i += 1) {
                const a = o.phase + time * o.def.speed + (i / o.def.packets) * Math.PI * 2;
                arr[i * 3] = Math.cos(a) * o.def.radius;
                arr[i * 3 + 1] = 0;
                arr[i * 3 + 2] = Math.sin(a) * o.def.radius;
            }
            o.geo.attributes.position.needsUpdate = true;
        });

        const p = (time % 2.2) / 2.2;
        pulse.scale.setScalar(0.03 + p * 0.2);
        pulseMaterial.uniforms.uAlpha.value = 1 - p;

        rig.rotation.y += (pointerX - rig.rotation.y) * 0.04;
        rig.rotation.x += (pointerY - rig.rotation.x) * 0.04;

        // Now and then the projection stutters, like a real one would.
        if (time > nextGlitch) {
            glitchUntil = time + 0.16;
            nextGlitch = time + 4 + Math.random() * 5;
        }
        if (time < glitchUntil) {
            shared.uFlicker.value = 0.4 + Math.random() * 0.6;
            rig.position.x = (Math.random() - 0.5) * 0.07;
        } else {
            shared.uFlicker.value = 0.94 + 0.06 * Math.sin(time * 17.0);
            rig.position.x = 0;
        }
    }

    function render() {
        renderer.render(scene, camera);
    }

    // Still frame for reduced motion: a settled pose, no glitch.
    if (still) {
        update(0.016);
        shared.uFlicker.value = 1;
        rig.position.x = 0;
        pulse.scale.setScalar(0.12);
        pulseMaterial.uniforms.uAlpha.value = 0.6;
    }

    let onScreen = true;
    let running = false;
    let last = 0;

    function frame(now) {
        if (!running) return;
        const dt = Math.min((now - last) / 1000 || 0.016, 0.05);
        last = now;
        update(dt);
        render();
        requestAnimationFrame(frame);
    }

    function sync() {
        const should = !still && onScreen && !document.hidden;
        if (should && !running) {
            running = true;
            last = performance.now();
            requestAnimationFrame(frame);
        } else if (!should) {
            running = false;
        }
    }

    if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
            onScreen = entries[0].isIntersecting;
            sync();
        }).observe(stage);
    }
    document.addEventListener('visibilitychange', sync);

    if ('ResizeObserver' in window) {
        new ResizeObserver(function () {
            fit();
            if (!running) render();
        }).observe(stage);
    }

    document.addEventListener('themechange', function () {
        applyTheme();
        if (!running) render();
    });

    render();
    stage.classList.add('is-live');
    sync();
}

if (stage && webglWorks()) {
    const go = function () {
        boot().catch(function (err) {
            console.warn('Hologram unavailable, keeping the CSS fallback.', err);
        });
    };
    if ('requestIdleCallback' in window) {
        requestIdleCallback(go, { timeout: 1500 });
    } else {
        setTimeout(go, 300);
    }
}
