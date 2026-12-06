(() => {
  const canvas = document.getElementById("hero-canvas");
  if (!canvas) return;

  // Palettes: Warm Orange (reference), Cool Grey, Mid-Dark Green
  const PALETTES = [
    {
      name: "orange",
      shadow: [0.16, 0.055, 0.015],
      mid: [0.83, 0.41, 0.15],
      highlight: [0.96, 0.81, 0.65],
      accent: [229, 131, 62],
    },
    {
      name: "grey",
      shadow: [0.08, 0.098, 0.125],
      mid: [0.37, 0.425, 0.48],
      highlight: [0.84, 0.875, 0.91],
      accent: [146, 162, 179],
    },
    {
      name: "green",
      shadow: [0.032, 0.075, 0.052],
      mid: [0.15, 0.30, 0.22],
      highlight: [0.62, 0.72, 0.64],
      accent: [78, 138, 107],
    },
  ];

  // Shared mood state exposed to main.js for the mood bar UI
  const state = {
    autoCycle: true,
    cyclePhase: 0, // 0..3 continuous
    targetPhase: 0,
    pointerX: 0.5,
    pointerY: 0.45,
    smoothPointerX: 0.5,
    smoothPointerY: 0.45,
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  };

  window.HeroMood = {
    setMood(index) {
      state.autoCycle = false;
      state.targetPhase = index;
    },
    setAuto(enabled) {
      state.autoCycle = enabled;
    },
    isAuto() {
      return state.autoCycle;
    },
    getActiveIndex() {
      return Math.round(state.cyclePhase) % 3;
    },
  };

  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (t) => t * t * (3 - 2 * t);

  function samplePalette(phase) {
    const wrapped = ((phase % 3) + 3) % 3;
    const i0 = Math.floor(wrapped);
    const i1 = (i0 + 1) % 3;
    // Slight dwell at each pure mood before smoothly transitioning
    const rawFrac = wrapped - i0;
    const blend = smoothstep(Math.max(0, Math.min(1, (rawFrac - 0.18) / 0.64)));

    const p0 = PALETTES[i0];
    const p1 = PALETTES[i1];

    return {
      shadow: [0, 1, 2].map((k) => lerp(p0.shadow[k], p1.shadow[k], blend)),
      mid: [0, 1, 2].map((k) => lerp(p0.mid[k], p1.mid[k], blend)),
      highlight: [0, 1, 2].map((k) => lerp(p0.highlight[k], p1.highlight[k], blend)),
      accent: [0, 1, 2].map((k) => Math.round(lerp(p0.accent[k], p1.accent[k], blend))),
    };
  }

  // Subtle pointer tracking for interactive light shift
  window.addEventListener(
    "pointermove",
    (e) => {
      state.pointerX = e.clientX / Math.max(1, window.innerWidth);
      state.pointerY = e.clientY / Math.max(1, window.innerHeight);
    },
    { passive: true }
  );

  // =========================================================
  // WEBGL ARCHITECTURAL CURVE SHADER
  // =========================================================
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: true,
    powerPreference: "high-performance",
  });

  if (gl) {
    const vsSource = `
      attribute vec2 a_position;
      varying vec2 v_uv;
      void main() {
        v_uv = a_position * 0.5 + 0.5;
        gl_Position = vec4(a_position, 0.0, 1.0);
      }
    `;

    const fsSource = `
      precision highp float;
      varying vec2 v_uv;

      uniform vec2 u_res;
      uniform float u_time;
      uniform vec2 u_pointer;
      uniform vec3 u_shadow;
      uniform vec3 u_mid;
      uniform vec3 u_highlight;

      // Smooth 2D value noise for organic sculptural plaster/stone relief
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float val = 0.0;
        float amp = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          val += amp * noise(p);
          p = rot * p * 2.02;
          amp *= 0.5;
        }
        return val;
      }

      void main() {
        vec2 uv = v_uv;
        float aspect = u_res.x / max(1.0, u_res.y);

        // Gentle pointer offset + breathing drift
        vec2 drift = vec2(
          sin(u_time * 0.16) * 0.025 + (u_pointer.x - 0.5) * 0.055,
          cos(u_time * 0.12) * 0.018 + (u_pointer.y - 0.5) * 0.035
        );

        vec2 p = uv + drift;

        // Sweeping architectural curved terrace / dome geometry inspired by the reference image
        float archCenterX = 0.48 + sin(u_time * 0.09) * 0.02;
        float archCurve = 0.68 - 0.24 * pow((p.x - archCenterX) * 1.35, 2.0);
        float wave = 0.015 * sin(p.x * 5.0 + u_time * 0.25) * cos(p.y * 3.0 - u_time * 0.18);
        float ridgeY = archCurve + wave;

        // Distance from the sculptural architectural lip
        float d = uv.y - ridgeY;

        // Organic tactile stone/plaster surface ripples
        float tex = fbm(vec2(p.x * 3.4 * aspect * 0.5, p.y * 4.2) + u_time * 0.02);
        float fineTex = fbm(vec2(p.x * 11.0, p.y * 14.0) - u_time * 0.015);

        // Upper sunlit terrace vs curved vertical drop vs lower basin floor
        float upperTerrace = smoothstep(-0.02, 0.045, d);
        float innerWall = smoothstep(-0.34, -0.01, d) * (1.0 - smoothstep(-0.01, 0.03, d));
        float lowerBasin = 1.0 - smoothstep(-0.36, -0.18, d);

        // Soft directional architectural shadow sweeping from bottom-left (just like reference)
        float diagShadow = smoothstep(0.08, 0.62, uv.x * 0.65 + uv.y * 0.85 - drift.x * 1.4);

        // Sunlit warm glow on top-right & central basin bowl
        float bowlCenter = exp(-pow((uv.x - 0.56 - drift.x) * 1.65, 2.0) - pow((uv.y - 0.28) * 2.1, 2.0));
        float rimGlow = exp(-pow((d + 0.01) * 18.0, 2.0)) * (0.65 + 0.35 * uv.x);

        // Combine illumination scalar (0 = deep shadow, 1 = bright sunlit stone)
        float light = 0.26;
        light += upperTerrace * (0.48 + 0.16 * uv.y);
        light += innerWall * (0.28 + 0.24 * diagShadow);
        light += lowerBasin * (0.36 * bowlCenter + 0.22 * diagShadow);
        light += rimGlow * 0.26;

        // Apply soft stone texture modulation
        light += (tex - 0.5) * 0.14 + (fineTex - 0.5) * 0.05;

        // Deep dramatic corner shadow on lower-left matching the reference composition
        float leftShadow = smoothstep(0.0, 0.42, uv.x * 0.82 + uv.y * 0.55);
        light *= mix(0.32, 1.0, leftShadow);

        light = clamp(light, 0.0, 1.0);

        // Smooth 3-stop tonal ramp: shadow -> midtone -> highlight
        vec3 col;
        if (light < 0.52) {
          col = mix(u_shadow, u_mid, smoothstep(0.0, 0.52, light));
        } else {
          col = mix(u_mid, u_highlight, smoothstep(0.52, 1.0, light));
        }

        // Subtle atmospheric bloom near the top center-right under the typography
        float topBloom = exp(-pow((uv.x - 0.64) * 1.5, 2.0) - pow((uv.y - 0.92) * 3.0, 2.0));
        col = mix(col, u_highlight, topBloom * 0.22);

        gl_FragColor = vec4(col, 1.0);
      }
    `;

    function compileShader(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    }

    const vs = compileShader(gl.VERTEX_SHADER, vsSource);
    const fs = compileShader(gl.FRAGMENT_SHADER, fsSource);
    const program = gl.createProgram();
    if (vs && fs && program) {
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
    }

    if (program && gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.useProgram(program);

      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW
      );

      const posLoc = gl.getAttribLocation(program, "a_position");
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      const uRes = gl.getUniformLocation(program, "u_res");
      const uTime = gl.getUniformLocation(program, "u_time");
      const uPointer = gl.getUniformLocation(program, "u_pointer");
      const uShadow = gl.getUniformLocation(program, "u_shadow");
      const uMid = gl.getUniformLocation(program, "u_mid");
      const uHighlight = gl.getUniformLocation(program, "u_highlight");

      function resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.floor(canvas.clientWidth * dpr);
        const h = Math.floor(canvas.clientHeight * dpr);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
          gl.viewport(0, 0, w, h);
        }
      }

      window.addEventListener("resize", resize);
      resize();

      let lastTs = performance.now();
      let animTime = 0;

      function render(now) {
        const dt = Math.min(0.05, (now - lastTs) / 1000);
        lastTs = now;

        if (!state.reducedMotion) {
          animTime += dt;
        }

        // Smoothly advance palette cycle: ~24s for full 3-mood loop
        if (state.autoCycle && !state.reducedMotion) {
          state.cyclePhase = (state.cyclePhase + dt * (3 / 24)) % 3;
        } else if (!state.autoCycle) {
          // Shortest wrapped distance to targetPhase
          let diff = state.targetPhase - (state.cyclePhase % 3);
          if (diff > 1.5) diff -= 3;
          if (diff < -1.5) diff += 3;
          state.cyclePhase = ((state.cyclePhase + diff * Math.min(1, dt * 4.5)) + 3) % 3;
        }

        state.smoothPointerX = lerp(state.smoothPointerX, state.pointerX, Math.min(1, dt * 4));
        state.smoothPointerY = lerp(state.smoothPointerY, state.pointerY, Math.min(1, dt * 4));

        const pal = samplePalette(state.cyclePhase);
        document.documentElement.style.setProperty(
          "--accent",
          `rgb(${pal.accent[0]}, ${pal.accent[1]}, ${pal.accent[2]})`
        );

        // Notify mood dots smoothly
        if (window.updateMoodDots) {
          window.updateMoodDots(Math.round(state.cyclePhase) % 3);
        }

        resize();
        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform1f(uTime, animTime);
        gl.uniform2f(uPointer, state.smoothPointerX, 1.0 - state.smoothPointerY);
        gl.uniform3fv(uShadow, pal.shadow);
        gl.uniform3fv(uMid, pal.mid);
        gl.uniform3fv(uHighlight, pal.highlight);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
        requestAnimationFrame(render);
      }

      requestAnimationFrame(render);
      return;
    }
  }

  // =========================================================
  // 2D CANVAS FALLBACK (If WebGL is unavailable)
  // =========================================================
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  function resize2D() {
    canvas.width = canvas.clientWidth;
    canvas.height = canvas.clientHeight;
  }
  window.addEventListener("resize", resize2D);
  resize2D();

  let last2D = performance.now();
  function render2D(now) {
    const dt = Math.min(0.05, (now - last2D) / 1000);
    last2D = now;

    if (state.autoCycle && !state.reducedMotion) {
      state.cyclePhase = (state.cyclePhase + dt * (3 / 24)) % 3;
    } else if (!state.autoCycle) {
      let diff = state.targetPhase - (state.cyclePhase % 3);
      if (diff > 1.5) diff -= 3;
      if (diff < -1.5) diff += 3;
      state.cyclePhase = ((state.cyclePhase + diff * Math.min(1, dt * 4.5)) + 3) % 3;
    }

    const pal = samplePalette(state.cyclePhase);
    const toRgb = (arr) =>
      `rgb(${Math.round(arr[0] * 255)}, ${Math.round(arr[1] * 255)}, ${Math.round(arr[2] * 255)})`;

    document.documentElement.style.setProperty(
      "--accent",
      `rgb(${pal.accent[0]}, ${pal.accent[1]}, ${pal.accent[2]})`
    );

    if (window.updateMoodDots) {
      window.updateMoodDots(Math.round(state.cyclePhase) % 3);
    }

    const grad = ctx.createRadialGradient(
      canvas.width * 0.62,
      canvas.height * 0.25,
      canvas.width * 0.05,
      canvas.width * 0.45,
      canvas.height * 0.65,
      canvas.width * 0.9
    );
    grad.addColorStop(0, toRgb(pal.highlight));
    grad.addColorStop(0.45, toRgb(pal.mid));
    grad.addColorStop(1, toRgb(pal.shadow));

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    requestAnimationFrame(render2D);
  }
  requestAnimationFrame(render2D);
})();
