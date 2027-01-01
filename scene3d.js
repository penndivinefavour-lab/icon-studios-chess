/* ============================================================
   ICON CHESS — Obsidian Atelier Procedural 3D Arena (Three.js)
   Real interactive WebGL 3D board + turned Staunton pieces.
   Zero external .glb/texture downloads. Automatic 2D fallback.
   Uses exact existing engine.js board state & theme tokens.
   ============================================================ */
(function (global) {
  'use strict';

  const SQ = 1.0;
  const BOARD_SIZE = SQ * 8;
  const HALF = BOARD_SIZE / 2;
  const BOARD_TOP_Y = 0.28;
  const FILES = 'abcdefgh';
  const RANKS = '87654321';

  const CAMERA_PRESETS = {
    broadcast: { pos: [0, 12.0, 9.4], target: [0, 0.15, 0.1] },
    showcase:  { pos: [3.6, 8.6, 11.8], target: [0, 0.3, 0.1] },
    overhead:  { pos: [0, 15.2, 0.01], target: [0, 0.15, 0] },
  };

  function hasWebGL() {
    if (!global.THREE) return false;
    try {
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl'));
    } catch (_) {
      return false;
    }
  }

  function makeGrainTexture(hex, isDark) {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = hex;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle natural wood / stone micro-grain
    for (let i = 0; i < 64; i++) {
      const y = (i / 64) * 256;
      const alpha = isDark ? (0.04 + (i % 5) * 0.012) : (0.02 + (i % 4) * 0.009);
      ctx.strokeStyle = isDark ? `rgba(255,236,210,${alpha})` : `rgba(80,55,32,${alpha})`;
      ctx.lineWidth = 1 + (i % 3);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(85, y + Math.sin(i * 0.7) * 5, 170, y - Math.cos(i * 0.5) * 5, 256, y);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = 4;
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function sqToWorld(r, c) {
    return {
      x: (c - 3.5) * SQ,
      z: (r - 3.5) * SQ,
    };
  }

  function buildLathe(pts, segs) {
    const vecs = pts.map(([r, y]) => new THREE.Vector2(r, y));
    return new THREE.LatheGeometry(vecs, segs);
  }

  // Procedural turned Staunton piece geometry builders
  function createPieceGeometryMap(segs) {
    const geo = {};

    // Pawn
    geo.p_body = buildLathe([
      [0.0, 0.0], [0.30, 0.0], [0.30, 0.06], [0.27, 0.11], [0.21, 0.18],
      [0.14, 0.42], [0.12, 0.52], [0.17, 0.56], [0.12, 0.60],
      [0.16, 0.67], [0.19, 0.76], [0.17, 0.85], [0.10, 0.91], [0.0, 0.92],
    ], segs);

    // Rook
    geo.r_body = buildLathe([
      [0.0, 0.0], [0.34, 0.0], [0.34, 0.07], [0.30, 0.14], [0.24, 0.22],
      [0.21, 0.68], [0.27, 0.76], [0.28, 0.96], [0.20, 0.96], [0.19, 0.84], [0.0, 0.84],
    ], segs);

    // Bishop
    geo.b_body = buildLathe([
      [0.0, 0.0], [0.33, 0.0], [0.33, 0.07], [0.29, 0.13], [0.22, 0.22],
      [0.15, 0.56], [0.21, 0.62], [0.14, 0.67],
      [0.21, 0.82], [0.20, 0.97], [0.14, 1.12], [0.06, 1.22], [0.0, 1.24],
    ], segs);
    geo.b_orb = new THREE.SphereGeometry(0.068, Math.max(12, Math.floor(segs * 0.6)), 10);

    // Queen
    geo.q_body = buildLathe([
      [0.0, 0.0], [0.36, 0.0], [0.36, 0.08], [0.31, 0.16], [0.24, 0.26],
      [0.16, 0.78], [0.23, 0.85], [0.16, 0.91],
      [0.22, 1.10], [0.27, 1.26], [0.23, 1.28], [0.16, 1.16], [0.08, 1.24], [0.0, 1.26],
    ], segs);
    geo.q_pearl = new THREE.SphereGeometry(0.042, 10, 8);
    geo.q_top = new THREE.SphereGeometry(0.068, 12, 10);

    // King
    geo.k_body = buildLathe([
      [0.0, 0.0], [0.38, 0.0], [0.38, 0.08], [0.33, 0.16], [0.25, 0.27],
      [0.17, 0.84], [0.25, 0.91], [0.18, 0.97],
      [0.26, 1.18], [0.25, 1.32], [0.17, 1.39], [0.10, 1.42], [0.0, 1.42],
    ], segs);

    // Knight base + sculpted extruded head profile
    geo.n_base = buildLathe([
      [0.0, 0.0], [0.34, 0.0], [0.34, 0.07], [0.30, 0.14], [0.24, 0.24], [0.19, 0.30], [0.0, 0.30],
    ], segs);
    const shape = new THREE.Shape();
    shape.moveTo(-0.18, 0.24);
    shape.lineTo(0.18, 0.24);
    shape.bezierCurveTo(0.24, 0.44, 0.22, 0.72, 0.13, 0.94);
    shape.lineTo(0.16, 1.07); // ear
    shape.lineTo(0.05, 0.99);
    shape.lineTo(-0.04, 1.03); // crest
    shape.bezierCurveTo(-0.12, 0.98, -0.18, 0.90, -0.25, 0.80);
    shape.lineTo(-0.31, 0.68); // snout
    shape.bezierCurveTo(-0.33, 0.60, -0.24, 0.56, -0.16, 0.62);
    shape.bezierCurveTo(-0.10, 0.66, -0.09, 0.56, -0.14, 0.46);
    shape.lineTo(-0.18, 0.24);
    geo.n_head = new THREE.ExtrudeGeometry(shape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.045,
      bevelSegments: 3,
      curveSegments: 10,
    });
    geo.n_head.translate(0, 0, -0.11);

    // Base chamfered brass collar ring
    geo.collar = new THREE.TorusGeometry(0.295, 0.018, 8, segs);
    geo.collar.rotateX(Math.PI / 2);

    // Shared marker geometries
    geo.dot = new THREE.CylinderGeometry(0.14, 0.14, 0.02, 20);
    geo.capRing = new THREE.RingGeometry(0.35, 0.43, 28);
    geo.capRing.rotateX(-Math.PI / 2);
    geo.selRing = new THREE.RingGeometry(0.38, 0.465, 32);
    geo.selRing.rotateX(-Math.PI / 2);
    geo.sqOverlay = new THREE.PlaneGeometry(SQ * 0.99, SQ * 0.99);
    geo.sqOverlay.rotateX(-Math.PI / 2);

    return geo;
  }

  class Arena3D {
    constructor(container, opts = {}) {
      this.container = container;
      this.onSquareTap = opts.onSquareTap || (() => {});
      this.quality = opts.quality || 'cinematic';
      this.cameraPreset = opts.cameraPreset || 'broadcast';
      this.flipped = false;
      this.reducedMotion = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;

      this.renderer = null;
      this.scene = null;
      this.camera = null;
      this.boardSquares = [];
      this.pieceMeshes = new Map(); // "r,c" -> { group, type, color }
      this.anims = [];
      this.markersGroup = new THREE.Group();
      this.piecesGroup = new THREE.Group();
      this.hintGroup = new THREE.Group();
      this.fxGroup = new THREE.Group();
      this.fxPulses = [];
      this.targetCamPos = new THREE.Vector3(0, 7.6, 6.2);
      this.targetLook = new THREE.Vector3(0, 0.2, 0.15);
      this.curLook = new THREE.Vector3(0, 0.2, 0.15);
      this.lastBoard = null;
      this.lastMeta = null;
      this.rafId = null;
      this.disposed = false;
      this.theme = { sqLight: '#EDE3D0', sqDark: '#6E523B', accent: '#D4AF6A' };
      this.pointerDownPos = null;
      this.raycaster = new THREE.Raycaster();
      this.pointer = new THREE.Vector2();

      this._init();
    }

    _init() {
      const segs = this.quality === 'balanced' ? 20 : 28;
      this.geo = createPieceGeometryMap(segs);

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color('#0B0C10');
      this.scene.fog = new THREE.Fog('#0B0C10', 18, 34);

      const w = Math.max(100, this.container.clientWidth || 340);
      const h = Math.max(100, this.container.clientHeight || 340);
      this.camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 60);
      this._applyPresetImmediate();

      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: this.quality === 'balanced' ? 'low-power' : 'high-performance',
      });
      this.renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, this.quality === 'balanced' ? 1.5 : 2));
      this.renderer.setSize(w, h);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if (THREE.sRGBEncoding) this.renderer.outputEncoding = THREE.sRGBEncoding;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping || THREE.ReinhardToneMapping;
      this.renderer.toneMappingExposure = 1.08;

      this.container.innerHTML = '';
      this.container.appendChild(this.renderer.domElement);
      this.renderer.domElement.style.display = 'block';
      this.renderer.domElement.style.width = '100%';
      this.renderer.domElement.style.height = '100%';
      this.renderer.domElement.style.touchAction = 'manipulation';

      this._buildLights();
      this._buildMaterials();
      this._buildChamberAndBoard();
      this.scene.add(this.markersGroup);
      this.scene.add(this.hintGroup);
      this.scene.add(this.fxGroup);
      this.scene.add(this.piecesGroup);

      this._bindEvents();
      this._startLoop();
    }

    _buildLights() {
      const hemi = new THREE.HemisphereLight('#DCD4C4', '#141822', 0.42);
      this.scene.add(hemi);

      // Warm tungsten studio key light
      const key = new THREE.DirectionalLight('#FFE4BA', 1.05);
      key.position.set(-6.4, 12.2, 6.8);
      key.castShadow = true;
      const sm = this.quality === 'balanced' ? 1024 : 2048;
      key.shadow.mapSize.set(sm, sm);
      key.shadow.camera.near = 2;
      key.shadow.camera.far = 30;
      const d = 6.5;
      key.shadow.camera.left = -d;
      key.shadow.camera.right = d;
      key.shadow.camera.top = d;
      key.shadow.camera.bottom = -d;
      key.shadow.bias = -0.0005;
      this.scene.add(key);

      // Cool slate rim light for obsidian silhouette clarity
      const rim = new THREE.DirectionalLight('#8FB0DE', 0.65);
      rim.position.set(7.0, 6.4, -8.0);
      this.scene.add(rim);

      // Subtle bounce from front
      const fill = new THREE.DirectionalLight('#D8C7AE', 0.18);
      fill.position.set(0, 3.5, 8);
      this.scene.add(fill);
    }

    _buildMaterials() {
      this.matWhite = new THREE.MeshStandardMaterial({
        color: '#F0E6D5',
        roughness: 0.28,
        metalness: 0.04,
      });
      this.matBlack = new THREE.MeshStandardMaterial({
        color: '#191C24',
        roughness: 0.26,
        metalness: 0.24,
      });
      this.matBrass = new THREE.MeshStandardMaterial({
        color: '#D4AF6A',
        roughness: 0.28,
        metalness: 0.85,
      });
      this.matBronze = new THREE.MeshStandardMaterial({
        color: '#9F7E48',
        roughness: 0.34,
        metalness: 0.78,
      });
      this.matFrame = new THREE.MeshStandardMaterial({
        color: '#2E2118',
        roughness: 0.42,
        metalness: 0.12,
      });
      this.matSqLight = new THREE.MeshStandardMaterial({
        map: makeGrainTexture(this.theme.sqLight, false),
        roughness: 0.46,
        metalness: 0.04,
      });
      this.matSqDark = new THREE.MeshStandardMaterial({
        map: makeGrainTexture(this.theme.sqDark, true),
        roughness: 0.42,
        metalness: 0.06,
      });
    }

    _buildChamberAndBoard() {
      // Dark architectural floor beneath plinth
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(22, 48),
        new THREE.MeshBasicMaterial({ color: '#090A0E' })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.34;
      floor.receiveShadow = true;
      this.scene.add(floor);

      // Stepped lower pedestal
      const ped = new THREE.Mesh(
        new THREE.BoxGeometry(BOARD_SIZE + 1.05, 0.26, BOARD_SIZE + 1.05),
        new THREE.MeshStandardMaterial({ color: '#14110E', roughness: 0.55, metalness: 0.18 })
      );
      ped.position.y = -0.20;
      ped.receiveShadow = true;
      this.scene.add(ped);

      // Outer wooden plinth frame
      this.frameMesh = new THREE.Mesh(
        new THREE.BoxGeometry(BOARD_SIZE + 0.78, 0.34, BOARD_SIZE + 0.78),
        this.matFrame
      );
      this.frameMesh.position.y = 0.09;
      this.frameMesh.receiveShadow = true;
      this.frameMesh.castShadow = true;
      this.scene.add(this.frameMesh);

      // Brushed brass inner inlay lip (sits just BELOW top of the 64 squares so squares gleam cleanly above it)
      const inlay = new THREE.Mesh(
        new THREE.BoxGeometry(BOARD_SIZE + 0.16, 0.045, BOARD_SIZE + 0.16),
        this.matBrass
      );
      inlay.position.y = BOARD_TOP_Y - 0.032;
      inlay.receiveShadow = true;
      this.scene.add(inlay);

      // 64 individual clickable squares (top sits cleanly at BOARD_TOP_Y)
      const sqGeo = new THREE.BoxGeometry(SQ, 0.06, SQ);
      this.boardSquares = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const isLight = (r + c) % 2 === 0;
          const m = new THREE.Mesh(sqGeo, isLight ? this.matSqLight : this.matSqDark);
          const pos = sqToWorld(r, c);
          m.position.set(pos.x, BOARD_TOP_Y - 0.03, pos.z);
          m.receiveShadow = true;
          m.userData = { r, c };
          this.scene.add(m);
          this.boardSquares.push(m);
        }
      }
    }

    _makePieceMesh(type, color) {
      const g = new THREE.Group();
      const mat = color === 'w' ? this.matWhite : this.matBlack;
      const trim = color === 'w' ? this.matBrass : this.matBronze;

      if (type === 'p') {
        const b = new THREE.Mesh(this.geo.p_body, mat);
        b.castShadow = b.receiveShadow = true;
        g.add(b);
      } else if (type === 'r') {
        const b = new THREE.Mesh(this.geo.r_body, mat);
        b.castShadow = b.receiveShadow = true;
        g.add(b);
        const cg = new THREE.BoxGeometry(0.11, 0.12, 0.11);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const cr = new THREE.Mesh(cg, mat);
          cr.position.set(Math.cos(a) * 0.225, 0.99, Math.sin(a) * 0.225);
          cr.rotation.y = -a;
          cr.castShadow = true;
          g.add(cr);
        }
      } else if (type === 'b') {
        const b = new THREE.Mesh(this.geo.b_body, mat);
        b.castShadow = b.receiveShadow = true;
        g.add(b);
        const orb = new THREE.Mesh(this.geo.b_orb, trim);
        orb.position.y = 1.28;
        orb.castShadow = true;
        g.add(orb);
      } else if (type === 'n') {
        const base = new THREE.Mesh(this.geo.n_base, mat);
        base.castShadow = base.receiveShadow = true;
        g.add(base);
        const head = new THREE.Mesh(this.geo.n_head, mat);
        head.castShadow = head.receiveShadow = true;
        // White knights face -Z (toward rank 8), Black face +Z
        head.rotation.y = color === 'w' ? -Math.PI / 2 : Math.PI / 2;
        g.add(head);
      } else if (type === 'q') {
        const b = new THREE.Mesh(this.geo.q_body, mat);
        b.castShadow = b.receiveShadow = true;
        g.add(b);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const pr = new THREE.Mesh(this.geo.q_pearl, trim);
          pr.position.set(Math.cos(a) * 0.245, 1.30, Math.sin(a) * 0.245);
          g.add(pr);
        }
        const top = new THREE.Mesh(this.geo.q_top, trim);
        top.position.y = 1.33;
        g.add(top);
      } else if (type === 'k') {
        const b = new THREE.Mesh(this.geo.k_body, mat);
        b.castShadow = b.receiveShadow = true;
        g.add(b);
        const cv = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.26, 0.065), trim);
        cv.position.y = 1.54;
        cv.castShadow = true;
        g.add(cv);
        const ch = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.06, 0.06), trim);
        ch.position.y = 1.58;
        ch.castShadow = true;
        g.add(ch);
      }

      const collar = new THREE.Mesh(this.geo.collar, trim);
      collar.position.y = 0.07;
      g.add(collar);

      const scale = type === 'p' ? 0.90 : type === 'r' || type === 'n' ? 0.94 : 0.96;
      g.scale.setScalar(scale);
      return g;
    }

    _updateTargetCamera() {
      const p = CAMERA_PRESETS[this.cameraPreset] || CAMERA_PRESETS.broadcast;
      const zSign = this.flipped ? -1 : 1;
      const xSign = this.flipped ? -1 : 1;
      const aspect = (this.container.clientWidth || 1) / Math.max(1, this.container.clientHeight || 1);
      // Slight breathing room for square/portrait frames so all 8 files + brass rim fit cleanly
      const distMult = aspect < 0.95 ? 1.18 : aspect < 1.15 ? 1.06 : 1.0;
      this.targetCamPos.set(p.pos[0] * xSign * distMult, p.pos[1] * distMult, p.pos[2] * zSign * distMult);
      this.targetLook.set(p.target[0] * xSign, p.target[1], p.target[2] * zSign);
    }

    _applyPresetImmediate() {
      this._updateTargetCamera();
      this.camera.position.copy(this.targetCamPos);
      this.curLook.copy(this.targetLook);
      this.camera.lookAt(this.curLook);
    }

    setTheme(theme) {
      if (!theme) return;
      this.theme = theme;
      if (this.matSqLight.map) this.matSqLight.map.dispose();
      if (this.matSqDark.map) this.matSqDark.map.dispose();
      this.matSqLight.map = makeGrainTexture(theme.sqLight, false);
      this.matSqDark.map = makeGrainTexture(theme.sqDark, true);
      this.matSqLight.needsUpdate = true;
      this.matSqDark.needsUpdate = true;
      if (this.matFrame && theme.accent) {
        const c = new THREE.Color(theme.sqDark).multiplyScalar(0.45);
        this.matFrame.color.copy(c);
      }
    }

    setCameraPreset(preset) {
      if (!CAMERA_PRESETS[preset]) preset = 'broadcast';
      this.cameraPreset = preset;
      this._updateTargetCamera();
      if (this.reducedMotion) this._applyPresetImmediate();
    }

    setFlipped(flipped) {
      this.flipped = !!flipped;
      this._updateTargetCamera();
      if (this.reducedMotion) this._applyPresetImmediate();
    }

    sync(board, meta = {}) {
      this.lastBoard = board;
      this.lastMeta = meta;
      if (meta.flipped !== undefined && meta.flipped !== this.flipped) {
        this.setFlipped(meta.flipped);
      }

      // Rebuild/update pieces cleanly
      while (this.piecesGroup.children.length) this.piecesGroup.remove(this.piecesGroup.children[0]);
      this.pieceMeshes.clear();

      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = board[r][c];
          if (!p) continue;
          const mesh = this._makePieceMesh(p.type, p.color);
          const pos = sqToWorld(r, c);
          const isSel = meta.selected && meta.selected.r === r && meta.selected.c === c;
          mesh.position.set(pos.x, BOARD_TOP_Y + (isSel ? 0.22 : 0), pos.z);
          this.piecesGroup.add(mesh);
          this.pieceMeshes.set(`${r},${c}`, { group: mesh, type: p.type, color: p.color });
        }
      }

      // Markers (last move, selected, check, legal dots/rings)
      while (this.markersGroup.children.length) this.markersGroup.remove(this.markersGroup.children[0]);

      const addOverlay = (r, c, color, opacity, yOff = 0.008) => {
        const m = new THREE.Mesh(
          this.geo.sqOverlay,
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
        );
        const pos = sqToWorld(r, c);
        m.position.set(pos.x, BOARD_TOP_Y + yOff, pos.z);
        this.markersGroup.add(m);
      };

      if (meta.showLast && meta.lastMove) {
        addOverlay(meta.lastMove.fromR, meta.lastMove.fromC, '#D4AF6A', 0.30, 0.005);
        addOverlay(meta.lastMove.toR, meta.lastMove.toC, '#D4AF6A', 0.38, 0.005);
      }
      if (meta.kingInCheck) {
        addOverlay(meta.kingInCheck.r, meta.kingInCheck.c, '#E05A5A', 0.46, 0.009);
      }
      if (meta.selected) {
        const sr = new THREE.Mesh(
          this.geo.selRing,
          new THREE.MeshBasicMaterial({ color: '#E6C98C', transparent: true, opacity: 0.92, depthWrite: false })
        );
        const sp = sqToWorld(meta.selected.r, meta.selected.c);
        sr.position.set(sp.x, BOARD_TOP_Y + 0.015, sp.z);
        this.markersGroup.add(sr);
      }
      if (meta.showDots && meta.legalMoves) {
        for (const mv of meta.legalMoves) {
          const mp = sqToWorld(mv.toR, mv.toC);
          if (board[mv.toR][mv.toC] || mv.enPassant) {
            const cr = new THREE.Mesh(
              this.geo.capRing,
              new THREE.MeshBasicMaterial({ color: '#D4AF6A', transparent: true, opacity: 0.88, depthWrite: false })
            );
            cr.position.set(mp.x, BOARD_TOP_Y + 0.016, mp.z);
            this.markersGroup.add(cr);
          } else {
            const dot = new THREE.Mesh(
              this.geo.dot,
              new THREE.MeshBasicMaterial({ color: '#14161D', transparent: true, opacity: 0.56 })
            );
            dot.position.set(mp.x, BOARD_TOP_Y + 0.015, mp.z);
            this.markersGroup.add(dot);
          }
        }
      }

      this.setHint(meta.hintMove || null);
    }

    // Subtle expanding floor ring pulse for captures, promotions & checkmate
    spawnPulse(r, c, color = '#E6C98C', durationMs = 520, maxScale = 1.65) {
      if (this.reducedMotion || this.disposed) return;
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.geo.selRing, mat);
      const pos = sqToWorld(r, c);
      mesh.position.set(pos.x, BOARD_TOP_Y + 0.024, pos.z);
      mesh.scale.setScalar(0.55);
      this.fxGroup.add(mesh);
      this.fxPulses.push({
        mesh,
        mat,
        start: performance.now(),
        duration: durationMs,
        maxScale,
      });
    }

    setHint(move) {
      while (this.hintGroup.children.length) this.hintGroup.remove(this.hintGroup.children[0]);
      if (!move) return;
      const p1 = sqToWorld(move.fromR, move.fromC);
      const p2 = sqToWorld(move.toR, move.toC);
      const start = new THREE.Vector3(p1.x, BOARD_TOP_Y + 0.12, p1.z);
      const end = new THREE.Vector3(p2.x, BOARD_TOP_Y + 0.12, p2.z);
      const dir = new THREE.Vector3().subVectors(end, start);
      const len = dir.length();
      if (len < 0.1) return;
      const arrow = new THREE.ArrowHelper(dir.normalize(), start, len, 0xE6C98C, 0.36, 0.24);
      this.hintGroup.add(arrow);
    }

    resize() {
      if (this.disposed || !this.renderer) return;
      const w = Math.max(100, this.container.clientWidth || 340);
      const h = Math.max(100, this.container.clientHeight || 340);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this._updateTargetCamera();
    }

    _bindEvents() {
      const dom = this.renderer.domElement;
      this._onResize = () => this.resize();
      global.addEventListener('resize', this._onResize);

      this._onDown = (e) => {
        this.pointerDownPos = { x: e.clientX, y: e.clientY };
      };
      this._onUp = (e) => {
        if (!this.pointerDownPos) return;
        const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
        this.pointerDownPos = null;
        if (dist > 14) return;
        const rect = dom.getBoundingClientRect();
        this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const hits = this.raycaster.intersectObjects(this.boardSquares, false);
        if (hits.length > 0) {
          const { r, c } = hits[0].object.userData;
          this.onSquareTap(r, c);
        }
      };
      dom.addEventListener('pointerdown', this._onDown);
      dom.addEventListener('pointerup', this._onUp);
    }

    _startLoop() {
      const tick = () => {
        if (this.disposed) return;
        this.rafId = requestAnimationFrame(tick);
        const lerp = this.reducedMotion ? 1.0 : 0.14;
        this.camera.position.lerp(this.targetCamPos, lerp);
        this.curLook.lerp(this.targetLook, lerp);
        this.camera.lookAt(this.curLook);

        if (this.fxPulses.length > 0) {
          const now = performance.now();
          for (let i = this.fxPulses.length - 1; i >= 0; i--) {
            const p = this.fxPulses[i];
            const t = Math.min(1, (now - p.start) / p.duration);
            const ease = 1 - Math.pow(1 - t, 3);
            p.mesh.scale.setScalar(0.55 + (p.maxScale - 0.55) * ease);
            p.mat.opacity = 0.9 * (1 - t);
            if (t >= 1) {
              this.fxGroup.remove(p.mesh);
              p.mat.dispose();
              this.fxPulses.splice(i, 1);
            }
          }
        }
        this.renderer.render(this.scene, this.camera);
      };
      tick();
    }

    dispose() {
      this.disposed = true;
      if (this.rafId) cancelAnimationFrame(this.rafId);
      global.removeEventListener('resize', this._onResize);
      if (this.renderer) {
        const dom = this.renderer.domElement;
        dom.removeEventListener('pointerdown', this._onDown);
        dom.removeEventListener('pointerup', this._onUp);
        this.renderer.dispose();
        if (dom.parentNode) dom.parentNode.removeChild(dom);
      }
    }
  }

  global.IconArena3D = { hasWebGL, Arena3D };
})(window);
