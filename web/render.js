(function (global) {
  const ZONE = [
    { name: "Heart chambers", fog: [0.18, 0.03, 0.05], wall: [0.78, 0.18, 0.2], accent: [0.98, 0.48, 0.4], radius: 5.4 },
    { name: "Arteries", fog: [0.2, 0.03, 0.05], wall: [0.86, 0.2, 0.2], accent: [1.0, 0.52, 0.36], radius: 4.3 },
    { name: "Lung alveoli", fog: [0.22, 0.1, 0.12], wall: [0.9, 0.52, 0.52], accent: [1.0, 0.78, 0.74], radius: 4.8 },
    { name: "Brain neurons", fog: [0.08, 0.05, 0.16], wall: [0.5, 0.38, 0.78], accent: [0.78, 0.7, 1.0], radius: 4.5 },
    { name: "Stomach", fog: [0.16, 0.1, 0.04], wall: [0.78, 0.58, 0.22], accent: [0.95, 0.8, 0.32], radius: 5.1 },
    { name: "Intestines", fog: [0.16, 0.08, 0.07], wall: [0.84, 0.5, 0.42], accent: [0.98, 0.7, 0.56], radius: 4.0 },
  ];

  function mat4() { return new Float32Array(16); }
  function ident(m) {
    m.fill(0); m[0] = m[5] = m[10] = m[15] = 1; return m;
  }
  function mul(a, b, o) {
    const r = o || mat4();
    for (let c = 0; c < 4; c++) {
      for (let r0 = 0; r0 < 4; r0++) {
        r[c * 4 + r0] =
          a[r0] * b[c * 4] + a[4 + r0] * b[c * 4 + 1] +
          a[8 + r0] * b[c * 4 + 2] + a[12 + r0] * b[c * 4 + 3];
      }
    }
    return r;
  }
  function perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2);
    const m = mat4();
    m[0] = f / aspect; m[5] = f;
    m[10] = (far + near) / (near - far);
    m[11] = -1;
    m[14] = (2 * far * near) / (near - far);
    return m;
  }
  function lookAt(ex, ey, ez, tx, ty, tz) {
    let zx = ex - tx, zy = ey - ty, zz = ez - tz;
    let zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl; zy /= zl; zz /= zl;
    let xx = zz, xy = 0, xz = -zx;
    let xl = Math.hypot(xx, xy, xz) || 1;
    xx /= xl; xy /= xl; xz /= xl;
    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;
    const m = ident(mat4());
    m[0] = xx; m[1] = yx; m[2] = zx;
    m[4] = xy; m[5] = yy; m[6] = zy;
    m[8] = xz; m[9] = yz; m[10] = zz;
    m[12] = -(xx * ex + xy * ey + xz * ez);
    m[13] = -(yx * ex + yy * ey + yz * ez);
    m[14] = -(zx * ex + zy * ey + zz * ez);
    return m;
  }
  function translate(x, y, z) {
    const m = ident(mat4());
    m[12] = x; m[13] = y; m[14] = z;
    return m;
  }
  function scale(x, y, z) {
    const m = ident(mat4());
    m[0] = x; m[5] = y; m[10] = z;
    return m;
  }
  function rotY(a) {
    const m = ident(mat4());
    const c = Math.cos(a), s = Math.sin(a);
    m[0] = c; m[2] = -s; m[8] = s; m[10] = c;
    return m;
  }
  function rotX(a) {
    const m = ident(mat4());
    const c = Math.cos(a), s = Math.sin(a);
    m[5] = c; m[6] = s; m[9] = -s; m[10] = c;
    return m;
  }

  function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(s) || "shader");
    }
    return s;
  }

  function makeProgram(gl) {
    const vs = `
      attribute vec3 aPos;
      attribute vec3 aNrm;
      attribute vec3 aCol;
      uniform mat4 uMVP;
      uniform mat4 uModel;
      varying vec3 vN;
      varying vec3 vCol;
      varying float vDist;
      uniform vec3 uCam;
      void main() {
        vec4 world = uModel * vec4(aPos, 1.0);
        vN = mat3(uModel) * aNrm;
        vCol = aCol;
        vDist = length(world.xyz - uCam);
        gl_Position = uMVP * vec4(aPos, 1.0);
      }
    `;
    const fs = `
      precision mediump float;
      varying vec3 vN;
      varying vec3 vCol;
      varying float vDist;
      uniform vec3 uLight;
      uniform vec3 uFog;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uPulse;
      void main() {
        vec3 n = normalize(vN);
        float key = max(dot(n, normalize(uLight)), 0.0);
        float fill = max(dot(n, normalize(vec3(-0.35, 0.2, -0.7))), 0.0);
        float rim = pow(1.0 - abs(n.z), 2.0) * 0.22;
        vec3 lit = vCol * (0.42 + 0.5 * key + 0.22 * fill + uPulse * 0.1) + rim * vCol;
        float fog = clamp((vDist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
        gl_FragColor = vec4(mix(lit, uFog, fog), 1.0);
      }
    `;
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(p) || "link");
    }
    return p;
  }

  function mesh(gl, verts, idx) {
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    return { vbo, ibo, count: idx.length };
  }

  function pushVert(verts, x, y, z, nx, ny, nz, r, g, b) {
    verts.push(x, y, z, nx, ny, nz, r, g, b);
  }

  function makeSphere(gl, stacks, slices, color) {
    const verts = [], idx = [];
    for (let i = 0; i <= stacks; i++) {
      const v = i / stacks;
      const phi = v * Math.PI;
      for (let j = 0; j <= slices; j++) {
        const u = j / slices;
        const th = u * Math.PI * 2;
        const x = Math.sin(phi) * Math.cos(th);
        const y = Math.cos(phi);
        const z = Math.sin(phi) * Math.sin(th);
        pushVert(verts, x, y, z, x, y, z, color[0], color[1], color[2]);
      }
    }
    for (let i = 0; i < stacks; i++) {
      for (let j = 0; j < slices; j++) {
        const a = i * (slices + 1) + j;
        const b = a + slices + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    return mesh(gl, verts, idx);
  }

  function makeBox(gl, color) {
    const c = color;
    const faces = [
      [0, 0, 1, 0, 0, 1], [0, 0, -1, 0, 0, -1],
      [0, 1, 0, 0, 1, 0], [0, -1, 0, 0, -1, 0],
      [1, 0, 0, 1, 0, 0], [-1, 0, 0, -1, 0, 0],
    ];
    const verts = [], idx = [];
    faces.forEach((f, fi) => {
      const [nx, ny, nz] = f.slice(3);
      const ux = ny, uy = nz, uz = nx;
      const vx = ny * uz - nz * uy;
      const vy = nz * ux - nx * uz;
      const vz = nx * uy - ny * ux;
      const base = fi * 4;
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      corners.forEach(([a, b]) => {
        pushVert(
          verts,
          nx + ux * a + vx * b,
          ny + uy * a + vy * b,
          nz + uz * a + vz * b,
          nx, ny, nz, c[0], c[1], c[2],
        );
      });
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    return mesh(gl, verts, idx);
  }

  function makeCylinder(gl, color) {
    const verts = [], idx = [];
    const n = 10;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = Math.cos(a), z = Math.sin(a);
      pushVert(verts, x, -1, z, x, 0, z, color[0], color[1], color[2]);
      pushVert(verts, x, 1, z, x, 0, z, color[0], color[1], color[2]);
    }
    for (let i = 0; i < n; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    return mesh(gl, verts, idx);
  }

  function glOptions() {
    return { antialias: false, alpha: false, failIfMajorPerformanceCaveat: false, powerPreference: "low-power" };
  }

  function getGL(canvas) {
    const opts = glOptions();
    return canvas.getContext("webgl2", opts)
      || canvas.getContext("webgl", opts)
      || canvas.getContext("experimental-webgl", opts);
  }

  function Renderer(canvas, gl) {
    const prog = makeProgram(gl);
    const loc = {
      pos: gl.getAttribLocation(prog, "aPos"),
      nrm: gl.getAttribLocation(prog, "aNrm"),
      col: gl.getAttribLocation(prog, "aCol"),
      mvp: gl.getUniformLocation(prog, "uMVP"),
      model: gl.getUniformLocation(prog, "uModel"),
      light: gl.getUniformLocation(prog, "uLight"),
      fog: gl.getUniformLocation(prog, "uFog"),
      fogNear: gl.getUniformLocation(prog, "uFogNear"),
      fogFar: gl.getUniformLocation(prog, "uFogFar"),
      pulse: gl.getUniformLocation(prog, "uPulse"),
      cam: gl.getUniformLocation(prog, "uCam"),
    };
    const sphereR = makeSphere(gl, 8, 10, [0.86, 0.12, 0.16]);
    const sphereW = makeSphere(gl, 7, 9, [0.92, 0.93, 0.9]);
    const sphereO = makeSphere(gl, 7, 9, [0.55, 0.85, 1.0]);
    const sphereN = makeSphere(gl, 7, 9, [0.95, 0.78, 0.28]);
    const sphereP = makeSphere(gl, 7, 9, [0.95, 0.45, 0.85]);
    const sphereV = makeSphere(gl, 7, 9, [0.55, 0.82, 0.32]);
    const box = makeBox(gl, [0.72, 0.55, 0.28]);
    const cyl = makeCylinder(gl, [0.86, 0.28, 0.28]);
    const floor = makeBox(gl, [0.55, 0.12, 0.14]);
    const tunnel = { vbo: gl.createBuffer(), ibo: gl.createBuffer(), count: 0 };
    let lastZone = -1;
    let lastDist = -999;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      return w / h;
    }

    function bindMesh(m) {
      gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibo);
      gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 36, 0);
      gl.vertexAttribPointer(loc.nrm, 3, gl.FLOAT, false, 36, 12);
      gl.vertexAttribPointer(loc.col, 3, gl.FLOAT, false, 36, 24);
    }

    function drawMesh(m, model, viewProj) {
      const mvp = mul(viewProj, model);
      gl.uniformMatrix4fv(loc.mvp, false, mvp);
      gl.uniformMatrix4fv(loc.model, false, model);
      bindMesh(m);
      gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
    }

    function rebuildTunnel(zone, dist) {
      const zinfo = ZONE[zone];
      const rings = 26;
      const sides = 12;
      const verts = [];
      const idx = [];
      const scroll = dist % 3.2;
      for (let i = 0; i <= rings; i++) {
        const z = -8 + i * 3.6 - scroll;
        const wave = zone === 5 ? Math.sin((z + dist) * 0.18) * 0.55 : 0;
        const pulse = 1 + Math.sin(dist * 0.35 + i * 0.4) * (zone === 0 ? 0.06 : 0.03);
        const radius = zinfo.radius * pulse;
        for (let s = 0; s <= sides; s++) {
          const a = (s / sides) * Math.PI * 2;
          const x = Math.cos(a) * radius + wave;
          const y = Math.sin(a) * radius * 0.92;
          const rib = (i % 2 === 0) ? 1.0 : 0.78;
          const shade = (0.7 + 0.3 * Math.max(0, Math.sin(a))) * rib;
          pushVert(
            verts, x, y, z,
            -Math.cos(a), -Math.sin(a), 0,
            Math.min(1, zinfo.wall[0] * shade + 0.08),
            Math.min(1, zinfo.wall[1] * shade),
            Math.min(1, zinfo.wall[2] * shade),
          );
        }
      }
      for (let i = 0; i < rings; i++) {
        for (let s = 0; s < sides; s++) {
          const a = i * (sides + 1) + s;
          const b = a + sides + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, tunnel.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, tunnel.ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.DYNAMIC_DRAW);
      tunnel.count = idx.length;
    }

    function drawDecor(zone, dist, viewProj) {
      const zinfo = ZONE[zone];
      const step = 7.2;
      const start = Math.floor(dist / step) * step;
      for (let i = 0; i < 10; i++) {
        const z = start + i * step - dist + 8;
        if (z < -4 || z > 80) continue;
        if (zone === 2) {
          for (let k = 0; k < 5; k++) {
            const a = k * 1.25 + i;
            const r = zinfo.radius * 0.78;
            const model = mul(translate(Math.cos(a) * r, Math.sin(a) * r * 0.9, z), scale(0.55, 0.55, 0.55));
            drawMesh(sphereW, model, viewProj);
          }
        } else if (zone === 3) {
          const a = i * 0.9;
          const model = mul(
            mul(translate(Math.cos(a) * 3.2, Math.sin(a) * 2.6, z), rotY(a)),
            scale(0.12, 0.12, 1.4),
          );
          drawMesh(cyl, model, viewProj);
        } else if (zone === 0 || zone === 1) {
          const model = mul(translate(0, 0, z), scale(zinfo.radius * 0.98, zinfo.radius * 0.9, 0.08));
          drawMesh(cyl, mul(model, rotX(Math.PI / 2)), viewProj);
        } else if (zone === 4) {
          const model = mul(translate(Math.sin(i) * 1.6, -zinfo.radius * 0.72, z), scale(1.1, 0.18, 1.1));
          drawMesh(sphereN, model, viewProj);
        } else {
          const model = mul(translate(0, 0, z), scale(zinfo.radius * 0.92, zinfo.radius * 0.86, 0.1));
          drawMesh(cyl, mul(model, rotX(Math.PI / 2)), viewProj);
        }
      }
    }

    function obstacleMesh(kind) {
      if (kind === 0) return box;
      if (kind === 1) return cyl;
      if (kind === 2) return sphereW;
      if (kind === 3) return sphereV;
      if (kind === 4) return sphereN;
      return sphereO;
    }

    function draw(snap) {
      const aspect = resize();
      const zone = Math.max(0, Math.min(5, snap.zone | 0));
      const zinfo = ZONE[zone];
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.clearColor(zinfo.fog[0], zinfo.fog[1], zinfo.fog[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(prog);
      gl.enableVertexAttribArray(loc.pos);
      gl.enableVertexAttribArray(loc.nrm);
      gl.enableVertexAttribArray(loc.col);
      gl.uniform3f(loc.light, 0.15, 0.9, -0.25);
      gl.uniform3f(loc.fog, zinfo.fog[0], zinfo.fog[1], zinfo.fog[2]);
      gl.uniform1f(loc.fogNear, 16);
      gl.uniform1f(loc.fogFar, 68);
      gl.uniform1f(loc.pulse, 0.5 + 0.5 * Math.sin(snap.time * 3.0));

      if (zone !== lastZone || Math.abs(snap.distance - lastDist) > 0.08) {
        rebuildTunnel(zone, snap.distance);
        lastZone = zone;
        lastDist = snap.distance;
      }

      const camX = snap.laneX * 0.5;
      const camY = 2.15 + snap.jumpY * 0.28;
      const camZ = -5.6;
      gl.uniform3f(loc.cam, camX, camY, camZ);
      const view = lookAt(camX, camY, camZ, snap.laneX * 0.75, 0.35 + snap.jumpY, 11);
      const proj = perspective(Math.PI / 2.7, aspect, 0.12, 90);
      const viewProj = mul(proj, view);

      drawMesh(tunnel, ident(mat4()), viewProj);
      const floorModel = mul(translate(0, -zinfo.radius * 0.78, 28), scale(2.55, 0.04, 40));
      drawMesh(floor, floorModel, viewProj);
      for (let lane = 0; lane < 3; lane++) {
        const lx = (lane - 1) * 1.7;
        drawMesh(box, mul(translate(lx, -zinfo.radius * 0.74, 28), scale(0.04, 0.03, 40)), viewProj);
      }
      drawDecor(zone, snap.distance, viewProj);

      const bob = Math.sin(snap.time * 10.0) * 0.05;
      const squash = snap.sliding ? 0.42 : 1;
      const player = mul(
        translate(snap.laneX, 0.62 * squash + snap.jumpY + bob, 0.2),
        scale(0.95, 0.36 * squash + 0.1, 0.95),
      );
      drawMesh(sphereR, player, viewProj);

      for (const o of snap.obstacles) {
        const x = (o.lane - 1) * 1.7;
        let model;
        if (o.kind === 1) {
          const open = Math.sin(snap.time * 2.4 + o.phase) > 0.05;
          const h = open ? 0.35 : 1.5;
          model = mul(translate(x, h, o.z), scale(0.85, h, 0.18));
        } else if (o.kind === 0) {
          model = mul(translate(x, 0.38, o.z), scale(0.7, 0.38, 0.7));
        } else if (o.kind === 4) {
          model = mul(translate(x, 0.28, o.z), scale(0.7, 0.28, 0.7));
        } else if (o.kind === 5) {
          model = mul(translate(x, 1.45, o.z), scale(0.55, 0.18, 0.9));
        } else if (o.kind === 3) {
          model = mul(translate(x, 1.05, o.z), scale(0.55, 0.55, 0.55));
        } else {
          model = mul(translate(x, 0.9, o.z), scale(0.7, 0.7, 0.7));
        }
        drawMesh(obstacleMesh(o.kind), model, viewProj);
      }

      for (const p of snap.pickups) {
        const x = (p.lane - 1) * 1.7;
        const spin = snap.time * 3.0;
        const model = mul(
          mul(translate(x, p.y + Math.sin(spin + p.z) * 0.12, p.z), rotY(spin)),
          scale(0.28, 0.28, 0.28),
        );
        const mesh = p.kind === 0 ? sphereO : p.kind === 1 ? sphereN : sphereP;
        drawMesh(mesh, model, viewProj);
      }
    }

    return { draw, mode: "webgl", zones: ZONE };
  }

  function rgb(c, a) {
    const r = Math.round(c[0] * 255), g = Math.round(c[1] * 255), b = Math.round(c[2] * 255);
    return a == null ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`;
  }

  function Renderer2D(canvas) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is unavailable");

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      return { w, h };
    }

    function project(laneX, y, z, w, h) {
      const persp = 1 / (1 + Math.max(-1, z) * 0.075);
      return {
        x: w * 0.5 + laneX * persp * w * 0.16,
        y: h * 0.30 + h * 0.58 * persp - y * persp * h * 0.08,
        s: persp,
      };
    }

    function draw(snap) {
      const { w, h } = resize();
      const zone = Math.max(0, Math.min(5, snap.zone | 0));
      const zinfo = ZONE[zone];
      const horizon = h * 0.30;
      ctx.fillStyle = rgb(zinfo.fog);
      ctx.fillRect(0, 0, w, h);

      const wall = ctx.createLinearGradient(0, horizon, 0, h);
      wall.addColorStop(0, rgb(zinfo.wall, 0.15));
      wall.addColorStop(1, rgb(zinfo.wall, 0.95));
      ctx.fillStyle = wall;
      ctx.beginPath();
      ctx.moveTo(w * 0.08, h);
      ctx.lineTo(w * 0.46, horizon);
      ctx.lineTo(w * 0.54, horizon);
      ctx.lineTo(w * 0.92, h);
      ctx.closePath();
      ctx.fill();

      const scroll = (snap.distance * 0.35) % 1;
      for (let i = 18; i >= 0; i--) {
        const z = i * 4.2 - scroll * 4.2;
        const p = project(0, 0, z, w, h);
        const rw = w * 0.42 * p.s;
        const rh = h * 0.16 * p.s;
        ctx.strokeStyle = rgb(zinfo.accent, 0.18 + 0.55 * p.s);
        ctx.lineWidth = Math.max(1, 3 * p.s);
        ctx.beginPath();
        ctx.ellipse(w * 0.5, horizon + (h * 0.62) * p.s * 0.15, rw, rh, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.strokeStyle = "rgba(255, 220, 120, 0.9)";
      ctx.lineWidth = Math.max(2, w * 0.004);
      for (let lane = 0; lane < 4; lane++) {
        const x0 = (lane - 1.5) * 1.7;
        ctx.beginPath();
        for (let z = 0; z <= 72; z += 4) {
          const p = project(x0, -0.7, z, w, h);
          if (z === 0) ctx.moveTo(p.x, h * 0.96);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }

      const items = [];
      for (const o of snap.obstacles) items.push({ kind: "obs", z: o.z, o });
      for (const p of snap.pickups) items.push({ kind: "pick", z: p.z, p });
      items.sort((a, b) => b.z - a.z);
      for (const item of items) {
        if (item.kind === "obs") {
          const o = item.o;
          const pt = project((o.lane - 1) * 1.7, o.y + 0.4, o.z, w, h);
          const size = Math.max(6, 34 * pt.s);
          ctx.fillStyle = o.kind === 2 ? "#ecece6" : o.kind === 3 ? "#8fd15a" : o.kind === 6 ? "#d67ad6" : o.kind === 5 ? "#9ad7ff" : "#d8b15a";
          ctx.beginPath();
          if (o.kind === 1) ctx.rect(pt.x - size * 0.7, pt.y - size, size * 1.4, size * 1.3);
          else ctx.ellipse(pt.x, pt.y, size * 0.7, size * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const p = item.p;
          const pt = project((p.lane - 1) * 1.7, p.y, p.z, w, h);
          const size = Math.max(4, 16 * pt.s);
          ctx.fillStyle = p.kind === 0 ? "#8ed8ff" : p.kind === 1 ? "#f0c44a" : "#f08ad8";
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const squash = snap.sliding ? 0.55 : 1;
      const player = project(snap.laneX, 0.55 * squash + snap.jumpY, 0.2, w, h);
      ctx.fillStyle = "#e23b3b";
      ctx.beginPath();
      ctx.ellipse(player.x, player.y, 28 * squash + 10, 16 * squash + 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(90, 8, 12, 0.55)";
      ctx.beginPath();
      ctx.ellipse(player.x, player.y, 12, 7 * squash, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    return { draw, mode: "2d", zones: ZONE };
  }

  function create(canvas) {
    const gl = getGL(canvas);
    if (gl) return Renderer(canvas, gl);
    return Renderer2D(canvas);
  }

  global.BodyRunRender = { create, Renderer, Renderer2D, ZONE };
})(window);
