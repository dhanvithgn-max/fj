(() => {
  'use strict';

  // --- Utilities ---
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const uid = () => Math.random().toString(36).slice(2, 10);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // --- Skeleton definition ---
  const BONE_DEFS = [
    ['hip', null, 0],
    ['neck', 'hip', 55],
    ['head', 'neck', 28],
    ['shoulderL', 'neck', 28],
    ['elbowL', 'shoulderL', 38],
    ['handL', 'elbowL', 34],
    ['shoulderR', 'neck', 28],
    ['elbowR', 'shoulderR', 38],
    ['handR', 'elbowR', 34],
    ['kneeL', 'hip', 50],
    ['footL', 'kneeL', 46],
    ['kneeR', 'hip', 50],
    ['footR', 'kneeR', 46],
  ];
  const BONE_NAMES = BONE_DEFS.map(b => b[0]);
  const PARENT = Object.fromEntries(BONE_DEFS.map(b => [b[0], b[1]]));
  const LENGTH = Object.fromEntries(BONE_DEFS.map(b => [b[0], b[2]]));
  const CHILDREN = {};
  for (const n of BONE_NAMES) CHILDREN[n] = [];
  for (const [n, p] of BONE_DEFS) if (p) CHILDREN[p].push(n);
  const SEGMENTS = BONE_DEFS.filter(b => b[1]).map(b => [b[1], b[0]]);
  const HANDLES = BONE_NAMES;

  function defaultPose(cx, groundY) {
    const hipY = groundY - 96;
    return {
      hip: { x: cx, y: hipY },
      neck: { x: cx, y: hipY - 55 },
      head: { x: cx, y: hipY - 83 },
      shoulderL: { x: cx - 28, y: hipY - 55 },
      elbowL: { x: cx - 46, y: hipY - 25 },
      handL: { x: cx - 52, y: hipY + 5 },
      shoulderR: { x: cx + 28, y: hipY - 55 },
      elbowR: { x: cx + 46, y: hipY - 25 },
      handR: { x: cx + 52, y: hipY + 5 },
      kneeL: { x: cx - 14, y: hipY + 50 },
      footL: { x: cx - 18, y: hipY + 96 },
      kneeR: { x: cx + 14, y: hipY + 50 },
      footR: { x: cx + 18, y: hipY + 96 },
    };
  }

  function makeFigure(name, cx, groundY, color) {
    return {
      id: uid(),
      name,
      color: color || '#1f2937',
      thickness: 4,
      joints: defaultPose(cx, groundY),
    };
  }

  function makeProp(type, x, y) {
    const base = {
      id: uid(),
      type,
      name: type === 'ball' ? 'Circle' : type === 'rect' ? 'Box' : type === 'triangle' ? 'Triangle' : type === 'star' ? 'Star' : type === 'line' ? 'Line' : type === 'freehand' ? 'Freehand' : 'Text',
      x: x ?? W / 2,
      y: y ?? H / 2,
      w: 60,
      h: 60,
      rotation: 0,
      fill: type === 'line' ? '#000000' : '#ef4444',
      stroke: '#1f2937',
      strokeWidth: 3,
      opacity: 1,
      text: 'Hello',
      points: [],
    };
    if (type === 'freehand') { base.fill = 'transparent'; base.stroke = '#1f2937'; base.strokeWidth = 4; base.w = 10; base.h = 10; }
    if (type === 'rect') { base.w = 90; base.h = 60; base.fill = '#60a5fa'; }
    if (type === 'triangle') { base.w = 90; base.h = 80; base.fill = '#f59e0b'; }
    if (type === 'star') { base.w = 80; base.h = 80; base.fill = '#facc15'; }
    if (type === 'line') { base.w = 140; base.h = 0; base.strokeWidth = 6; base.stroke = '#334155'; }
    if (type === 'text') { base.w = 140; base.h = 40; base.fill = '#111827'; base.stroke = 'transparent'; base.strokeWidth = 0; }
    if (type === 'ball') { base.w = 70; base.h = 70; base.fill = '#ef4444'; }
    return base;
  }

  function normalizeProp(p) {
    const base = makeProp(p.type || 'ball', p.x ?? W/2, p.y ?? H/2);
    base.id = p.id || base.id;
    base.name = p.name || base.name;
    base.x = Number(p.x) || 0;
    base.y = Number(p.y) || 0;
    base.w = clamp(Number(p.w) || base.w, 5, 800);
    base.h = clamp(Number(p.h) || base.h, 0, 800);
    base.rotation = Number(p.rotation) || 0;
    base.fill = p.fill || base.fill;
    base.stroke = p.stroke || base.stroke;
    base.strokeWidth = Number(p.strokeWidth) || 0;
    base.opacity = clamp(Number(p.opacity) || 1, 0.05, 1);
    base.text = typeof p.text === 'string' ? p.text : base.text;
    if (Array.isArray(p.points)) base.points = p.points.map(pt => ({ x: Number(pt.x) || 0, y: Number(pt.y) || 0 }));
    return base;
  }

  // --- DOM ---
  const canvas = document.getElementById('stage');
  let ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const GROUND_Y = H - 70;
  const STORAGE_KEY = 'stick-animation-studio-project-v2';
  const SETTINGS_KEY = 'stick-animation-studio-settings-v2';

  // --- State ---
  let state = {
    figures: [],
    props: [],
    frames: [],
    currentFrame: 0,
    selectedFigureId: null,
    selectedPropId: null,
    playing: false,
    fps: 12,
    onion: true,
    onionOpacity: 0.18,
    loop: true,
    bgColor: '#ffffff',
    bgBrightness: 100,
    bgImageData: null,
    showGround: true,
    showGrid: false,
    darkMode: true,
    zoom: 1,
    onionDepth: 1,
    drawTool: null,
    drawColor: '#1f2937',
    drawThickness: 4,
    snap: false,
    projectName: 'Untitled animation',
    activeTarget: 'figure',
  };

  let playTimer = null;
  let drag = null;
  let bgImageEl = null;
  let bgImageAdjusted = null;
  let bgImageAdjustedKey = '';
  let copiedPose = null;
  let history = [];
  let historyIndex = -1;
  let historyLock = false;
  let autosave = true;
  let autoUpdate = true;
  let autosaveTimer = null;
  let lastAutosaveAt = 0;
  let savedSections = null;
  let savedCoachHidden = false;
  let modalResolver = null;
  let nudgeDirty = false;

  function sectionPrefsFromDom() {
    const sections = {};
    document.querySelectorAll('.panel-section[data-section]').forEach(sec => {
      sections[sec.dataset.section] = sec.classList.contains('open');
    });
    return sections;
  }

  // --- History / Undo ---
  function serializeProject() {
    return {
      version: 4,
      name: state.projectName || 'Untitled animation',
      type: 'stick-animation-studio',
      fps: state.fps,
      bgColor: state.bgColor,
      bgBrightness: state.bgBrightness,
      bgImageData: state.bgImageData || null,
      showGround: state.showGround,
      showGrid: state.showGrid,
      onion: state.onion,
      onionOpacity: state.onionOpacity,
      onionDepth: state.onionDepth,
      snap: state.snap,
      loop: state.loop,
      frames: state.frames,
      currentFrame: state.currentFrame,
      selectedFigureId: state.selectedFigureId,
      selectedPropId: state.selectedPropId,
    };
  }

  function captureHistory(label) {
    if (historyLock) return;
    commitFrame();
    const snap = JSON.stringify(serializeProject());
    // Avoid duplicate snapshots
    if (historyIndex >= 0 && history[historyIndex] && history[historyIndex].snap === snap) return;
    // Drop redo branch
    history = history.slice(0, historyIndex + 1);
    history.push({ snap, label: label || 'edit', ts: Date.now() });
    // Cap history
    if (history.length > 80) {
      history.shift();
    } else {
      historyIndex++;
    }
    if (historyIndex >= history.length) historyIndex = history.length - 1;
    updateUndoRedoButtons();
    scheduleAutosave();
  }

  function restoreHistory(index) {
    if (index < 0 || index >= history.length) return;
    historyLock = true;
    try {
      const data = JSON.parse(history[index].snap);
      applyProjectData(data, { keepHistory: true });
      historyIndex = index;
      updateUndoRedoButtons();
      scheduleAutosave();
      setStatus(index < history.length - 1 ? 'Undo' : 'Redo');
    } finally {
      historyLock = false;
    }
  }

  function undo() {
    if (state.playing) return;
    if (historyIndex > 0) restoreHistory(historyIndex - 1);
    else setStatus('Nothing to undo');
  }
  function redo() {
    if (state.playing) return;
    if (historyIndex < history.length - 1) restoreHistory(historyIndex + 1);
    else setStatus('Nothing to redo');
  }
  function updateUndoRedoButtons() {
    const u = document.getElementById('btn-undo');
    const r = document.getElementById('btn-redo');
    if (u) u.disabled = historyIndex <= 0;
    if (r) r.disabled = historyIndex >= history.length - 1;
  }

  // --- Autosave ---
  function scheduleAutosave() {
    if (!autosave) return;
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeProject()));
        lastAutosaveAt = Date.now();
        const el = document.getElementById('autosave-status');
        if (el) el.textContent = 'Autosaved ' + new Date(lastAutosaveAt).toLocaleTimeString();
      } catch (e) {
        const el = document.getElementById('autosave-status');
        if (el) el.textContent = 'Autosave failed (storage full?)';
      }
    }, 500);
  }

  function loadAutosave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.frames) || data.frames.length === 0) return false;
      applyProjectData(data, { keepHistory: false });
      return true;
    } catch (e) {
      return false;
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({
        autosave,
        autoUpdate,
        darkMode: state.darkMode,
        bgBrightness: state.bgBrightness,
        zoom: state.zoom,
        snap: state.snap,
        coachHidden: document.getElementById('coach')?.classList.contains('hidden') || false,
        drawColor: state.drawColor,
        drawThickness: state.drawThickness,
        sections: sectionPrefsFromDom(),
      }));
    } catch (e) {}
  }
  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (typeof s.autosave === 'boolean') autosave = s.autosave;
      if (typeof s.autoUpdate === 'boolean') autoUpdate = s.autoUpdate;
      if (typeof s.darkMode === 'boolean') state.darkMode = s.darkMode; else state.darkMode = true;
      if (typeof s.zoom === 'number') state.zoom = clamp(s.zoom, 0.5, 2);
      if (typeof s.snap === 'boolean') state.snap = s.snap;
      if (typeof s.bgBrightness === 'number') state.bgBrightness = clamp(s.bgBrightness, 50, 150);
      if (typeof s.drawColor === 'string') state.drawColor = s.drawColor;
      if (typeof s.drawThickness === 'number') state.drawThickness = clamp(s.drawThickness, 2, 12);
      if (s.sections && typeof s.sections === 'object') savedSections = s.sections;
      if (s.coachHidden) savedCoachHidden = true;
    } catch (e) {}
  }

  // --- Project load/apply ---
  function applyProjectData(data, opts = {}) {
    stopPlayback();
    state.frames = clone(data.frames);
    // ensure frame/figure/prop structure
    state.frames = state.frames.map(fr => ({
      figures: Array.isArray(fr.figures) ? fr.figures.map(normalizeFigure) : [],
      props: Array.isArray(fr.props) ? fr.props.map(normalizeProp) : []
    })).filter(fr => fr.figures.length > 0 || fr.props.length > 0);
    if (state.frames.length === 0) {
      const f1 = makeFigure('Figure 1', W / 2, GROUND_Y, '#1f2937');
      state.frames = [{ figures: [f1], props: [] }];
    }
    state.fps = clamp(Number(data.fps) || 12, 1, 30);
    state.bgColor = data.bgColor || '#ffffff';
    state.bgBrightness = clamp(Number(data.bgBrightness) || 100, 50, 150);
    state.bgImageData = data.bgImageData || null;
    state.showGround = data.showGround !== false;
    state.showGrid = !!data.showGrid;
    state.onion = data.onion !== false;
    state.onionOpacity = clamp(Number(data.onionOpacity) || 0.18, 0.03, 0.8);
    state.onionDepth = clamp(Number(data.onionDepth) || 1, 1, 3);
    if (typeof data.snap === 'boolean') state.snap = data.snap;
    state.projectName = (data.name || state.projectName || 'Untitled animation').toString().slice(0, 48);
    state.loop = data.loop !== false;
    state.currentFrame = clamp(Number(data.currentFrame) || 0, 0, state.frames.length - 1);
    state.figures = clone(state.frames[state.currentFrame].figures);
    state.props = clone(state.frames[state.currentFrame].props || []);
    const selId = data.selectedFigureId;
    state.selectedFigureId = state.figures.find(f => f.id === selId) ? selId : (state.figures[0] ? state.figures[0].id : null);
    const selProp = data.selectedPropId;
    state.selectedPropId = state.props.find(p => p.id === selProp) ? selProp : null;
    loadBgImageFromData(state.bgImageData);
    applyDarkMode();
    applyZoom();
    syncUI();
    draw();
    if (!opts.keepHistory) {
      history = [];
      historyIndex = -1;
      captureHistory('load');
    }
  }

  function normalizeFigure(fig) {
    const base = makeFigure(fig.name || 'Figure', W / 2, GROUND_Y, fig.color || '#1f2937');
    base.id = fig.id || base.id;
    base.thickness = clamp(Number(fig.thickness) || 4, 1, 20);
    base.joints = base.joints;
    if (fig.joints && typeof fig.joints === 'object') {
      for (const n of BONE_NAMES) {
        if (fig.joints[n] && typeof fig.joints[n].x === 'number' && typeof fig.joints[n].y === 'number') {
          base.joints[n] = { x: fig.joints[n].x, y: fig.joints[n].y };
        }
      }
    }
    return base;
  }

  // --- Core frame/figure helpers ---
  function snapshotFigures() { return clone(state.figures); }
  function snapshotProps() { return clone(state.props || []); }

  function commitFrame() {
    if (!state.frames[state.currentFrame]) return;
    state.frames[state.currentFrame].figures = clone(state.figures);
    state.frames[state.currentFrame].props = clone(state.props || []);
  }

  function loadFrame(index) {
    index = clamp(index, 0, state.frames.length - 1);
    state.currentFrame = index;
    state.figures = clone(state.frames[index].figures);
    state.props = clone(state.frames[index].props || []);
    if (!state.figures.find(f => f.id === state.selectedFigureId)) {
      state.selectedFigureId = state.figures[0] ? state.figures[0].id : null;
    }
    if (!state.props.find(p => p.id === state.selectedPropId)) {
      state.selectedPropId = null;
    }
    syncUI();
    draw();
  }

  function getFigure(id) { return state.figures.find(f => f.id === id) || null; }
  function selectedFigure() { return getFigure(state.selectedFigureId); }
  function getProp(id) { return (state.props || []).find(p => p.id === id) || null; }
  function selectedProp() { return getProp(state.selectedPropId); }

  // --- Geometry / posing ---
  function moveJoint(figure, jointName, targetX, targetY) {
    const joints = figure.joints;
    const parent = PARENT[jointName];
    const pt = { x: targetX, y: targetY };

    if (parent) {
      const p = joints[parent];
      const len = LENGTH[jointName];
      const dx = pt.x - p.x;
      const dy = pt.y - p.y;
      const d = Math.hypot(dx, dy) || 0.0001;
      joints[jointName] = { x: p.x + (dx / d) * len, y: p.y + (dy / d) * len };
    } else {
      const old = joints[jointName];
      const dx = pt.x - old.x;
      const dy = pt.y - old.y;
      for (const n of BONE_NAMES) {
        joints[n] = { x: joints[n].x + dx, y: joints[n].y + dy };
      }
      return;
    }
    propagateChildren(joints, jointName);
  }

  function propagateChildren(joints, name) {
    for (const child of CHILDREN[name]) {
      const parentPt = joints[name];
      const childPt = joints[child];
      const len = LENGTH[child];
      const dx = childPt.x - parentPt.x;
      const dy = childPt.y - parentPt.y;
      const d = Math.hypot(dx, dy) || 0.0001;
      joints[child] = { x: parentPt.x + (dx / d) * len, y: parentPt.y + (dy / d) * len };
      propagateChildren(joints, child);
    }
  }

  function getFigureCenter(fig) {
    let sx = 0, sy = 0;
    for (const n of BONE_NAMES) { sx += fig.joints[n].x; sy += fig.joints[n].y; }
    return { x: sx / BONE_NAMES.length, y: sy / BONE_NAMES.length };
  }

  function scaleFigure(fig, factor) {
    const c = fig.joints.hip; // scale around hip
    for (const n of BONE_NAMES) {
      if (n === 'hip') continue;
      fig.joints[n] = {
        x: c.x + (fig.joints[n].x - c.x) * factor,
        y: c.y + (fig.joints[n].y - c.y) * factor,
      };
    }
    // Re-enforce bone lengths? No - scaling intentionally changes lengths.
    // But we need to keep hierarchy consistent. Since we scaled absolute positions uniformly
    // around hip, proportions remain consistent.
  }

  function getFigureScale(fig) {
    // approximate scale relative to default hip-to-neck distance
    const d = dist(fig.joints.hip, fig.joints.neck);
    return d / 55;
  }

  function bendFigure(fig, amount) {
    // amount: -80..80, degrees-like offset applied to elbows/knees relative to their parent direction
    // Positive bends elbows/knees "forward/outward" in a stylized way.
    const j = fig.joints;
    const rad = (amount * Math.PI) / 180;

    function bendLimb(baseName, midName, endName, sideSign) {
      const base = j[baseName];
      const mid = j[midName];
      const end = j[endName];
      const len1 = dist(base, mid) || LENGTH[midName];
      const len2 = dist(mid, end) || LENGTH[endName];
      // base direction from base to current end
      const dx = end.x - base.x;
      const dy = end.y - base.y;
      const baseAng = Math.atan2(dy, dx);
      // Apply bend as a rotation offset for the mid joint around the base direction
      // Keep end roughly in same direction but bend the elbow/knee
      const midAng = baseAng + (rad * sideSign);
      const newMid = {
        x: base.x + Math.cos(midAng) * len1,
        y: base.y + Math.sin(midAng) * len1,
      };
      // end continues from mid, angled slightly back
      const endAng = baseAng - (rad * 0.35 * sideSign);
      const newEnd = {
        x: newMid.x + Math.cos(endAng) * len2,
        y: newMid.y + Math.sin(endAng) * len2,
      };
      j[midName] = newMid;
      j[endName] = newEnd;
    }

    // Only bend if amount is not zero; store baseline by resetting limbs relative to shoulders/hips first?
    // Simpler: apply relative to current default direction using shoulder/hip as base.
    // We'll compute using the upper limb direction as reference.
    // For arms: base shoulder, mid elbow, end hand. sideSign gives opposite directions.
    // Determine direction from shoulder to hand for reference.
    // We need a stable reference: use the vector from neck->shoulder for arms and hip->knee default for legs.
    // Easier approach: bend based on current limb direction.
    const lArmAng = Math.atan2(j.handL.y - j.shoulderL.y, j.handL.x - j.shoulderL.x);
    const rArmAng = Math.atan2(j.handR.y - j.shoulderR.y, j.handR.x - j.shoulderR.x);
    const lLegAng = Math.atan2(j.footL.y - j.hip.y, j.footL.x - j.hip.x);
    const rLegAng = Math.atan2(j.footR.y - j.hip.y, j.footR.x - j.hip.x);

    function applyBend(base, mid, end, refAng, sideSign) {
      const len1 = dist(j[base], j[mid]) || LENGTH[mid];
      const len2 = dist(j[mid], j[end]) || LENGTH[end];
      const midAng = refAng + rad * sideSign;
      j[mid] = { x: j[base].x + Math.cos(midAng) * len1, y: j[base].y + Math.sin(midAng) * len1 };
      const endAng = refAng - rad * 0.35 * sideSign;
      j[end] = { x: j[mid].x + Math.cos(endAng) * len2, y: j[mid].y + Math.sin(endAng) * len2 };
    }

    // Left arm bends "outward" (negative side relative to screen), right opposite
    applyBend('shoulderL', 'elbowL', 'handL', lArmAng, -1);
    applyBend('shoulderR', 'elbowR', 'handR', rArmAng, 1);
    applyBend('hip', 'kneeL', 'footL', lLegAng, -1);
    applyBend('hip', 'kneeR', 'footR', rLegAng, 1);
  }

  function flipFigure(fig) {
    const axis = fig.joints.hip.x;
    // mirror all joints horizontally
    for (const n of BONE_NAMES) {
      fig.joints[n].x = axis + (axis - fig.joints[n].x);
    }
    // swap left/right joints to keep naming sensible
    const swaps = [
      ['shoulderL','shoulderR'], ['elbowL','elbowR'], ['handL','handR'],
      ['kneeL','kneeR'], ['footL','footR']
    ];
    for (const [a,b] of swaps) {
      const tmp = fig.joints[a];
      fig.joints[a] = fig.joints[b];
      fig.joints[b] = tmp;
    }
  }

  const DOWN = Math.PI / 2;

  function buildStick(hipX, hipY, spec) {
    const place = (parent, angle, length) => ({
      x: parent.x + Math.cos(angle) * length,
      y: parent.y + Math.sin(angle) * length,
    });
    const j = { hip: { x: hipX, y: hipY } };
    j.neck = place(j.hip, spec.torso ?? -Math.PI / 2, 55);
    j.head = place(j.neck, spec.head ?? -Math.PI / 2, 28);
    j.shoulderL = place(j.neck, Math.PI, 28);
    j.shoulderR = place(j.neck, 0, 28);
    j.elbowL = place(j.shoulderL, spec.uArmL, 38);
    j.handL = place(j.elbowL, spec.lArmL, 34);
    j.elbowR = place(j.shoulderR, spec.uArmR, 38);
    j.handR = place(j.elbowR, spec.lArmR, 34);
    j.kneeL = place(j.hip, spec.uLegL, 50);
    j.footL = place(j.kneeL, spec.lLegL, 46);
    j.kneeR = place(j.hip, spec.uLegR, 50);
    j.footR = place(j.kneeR, spec.lLegR, 46);
    return j;
  }

  function scaleJointsAroundHip(joints, factor) {
    if (Math.abs(factor - 1) < 0.02) return joints;
    const c = joints.hip;
    const out = { hip: { x: c.x, y: c.y } };
    for (const n of BONE_NAMES) {
      if (n === 'hip') continue;
      out[n] = {
        x: c.x + (joints[n].x - c.x) * factor,
        y: c.y + (joints[n].y - c.y) * factor,
      };
    }
    return out;
  }

  function presetPoses(kind, hipX) {
    const poses = [];
    if (kind === 'walk' || kind === 'run') {
      const n = kind === 'run' ? 6 : 8;
      const amp = kind === 'run' ? 0.72 : 0.5;
      const arm = kind === 'run' ? 0.95 : 0.58;
      const baseY = GROUND_Y - (kind === 'run' ? 102 : 96);
      for (let i = 0; i < n; i++) {
        const phase = (i / n) * Math.PI * 2;
        const swing = Math.sin(phase);
        const liftL = Math.max(0, swing);
        const liftR = Math.max(0, -swing);
        const bob = -Math.abs(Math.cos(phase)) * (kind === 'run' ? 7 : 4);
        const lDir = DOWN + swing * amp;
        const rDir = DOWN - swing * amp;
        poses.push(buildStick(hipX, baseY + bob, {
          uArmL: DOWN - swing * arm,
          lArmL: DOWN - swing * arm * 0.25,
          uArmR: DOWN + swing * arm,
          lArmR: DOWN + swing * arm * 0.25,
          uLegL: lDir - liftL * 0.55,
          lLegL: lDir + liftL * 1.1,
          uLegR: rDir - liftR * 0.55,
          lLegR: rDir + liftR * 1.1,
        }));
      }
    } else if (kind === 'wave') {
      const baseY = GROUND_Y - 96;
      for (let i = 0; i < 8; i++) {
        const w = Math.sin((i / 8) * Math.PI * 2);
        poses.push(buildStick(hipX, baseY + Math.sin((i / 8) * Math.PI * 2) * -2, {
          head: -Math.PI / 2 + w * 0.06,
          uArmL: DOWN + 0.2,
          lArmL: DOWN + 0.35,
          uArmR: -1.15 + w * 0.08,
          lArmR: -Math.PI / 2 + w * 0.9,
          uLegL: DOWN + 0.12,
          lLegL: DOWN + 0.08,
          uLegR: DOWN - 0.12,
          lLegR: DOWN - 0.05,
        }));
      }
    } else if (kind === 'jump') {
      const keys = [
        { y: 4, knee: 0.08, arm: 0.05 },
        { y: 18, knee: 0.95, arm: 0.25 },
        { y: -28, knee: 0.2, arm: 0.75 },
        { y: -108, knee: 0.85, arm: 1 },
        { y: -58, knee: 0.25, arm: 0.7 },
        { y: 16, knee: 1, arm: 0.15 },
        { y: 2, knee: 0.12, arm: 0.05 },
      ];
      for (const k of keys) {
        const armLift = k.arm * Math.PI * 0.82;
        poses.push(buildStick(hipX, GROUND_Y - 96 + k.y, {
          uArmL: DOWN + armLift,
          lArmL: DOWN + armLift * 0.92,
          uArmR: DOWN - armLift,
          lArmR: DOWN - armLift * 0.92,
          uLegL: DOWN + 0.22,
          lLegL: DOWN + k.knee * 0.95,
          uLegR: DOWN - 0.22,
          lLegR: DOWN + k.knee * 0.95,
        }));
      }
    }
    return poses;
  }

  function fileSlug() {
    return (state.projectName || 'animation').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'animation';
  }

  function formatDuration() {
    const secs = state.frames.length / clamp(state.fps || 12, 1, 60);
    return (secs < 10 ? secs.toFixed(1) : String(Math.round(secs))) + 's';
  }

  function moveFigureTo(fig, x, y) {
    const dx = x - fig.joints.hip.x;
    const dy = y - fig.joints.hip.y;
    for (const n of BONE_NAMES) {
      fig.joints[n].x += dx;
      fig.joints[n].y += dy;
    }
  }

  // --- Drawing ---
  function adjustBrightness(hex, pct) {
    const factor = clamp(Number(pct) || 100, 50, 150) / 100;
    let h = String(hex || '#ffffff').trim().replace(/^#/, '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const n = parseInt(h, 16);
    if (!Number.isFinite(n)) return `rgb(${Math.round(255 * factor)}, ${Math.round(255 * factor)}, ${Math.round(255 * factor)})`;
    const r = clamp(Math.round(((n >> 16) & 255) * factor), 0, 255);
    const g = clamp(Math.round(((n >> 8) & 255) * factor), 0, 255);
    const b = clamp(Math.round((n & 255) * factor), 0, 255);
    return `rgb(${r}, ${g}, ${b})`;
  }

  function backgroundFill() {
    return adjustBrightness(state.bgColor, state.bgBrightness);
  }

  function getAdjustedBgImage() {
    if (!bgImageEl || !bgImageEl.complete || !bgImageEl.naturalWidth) return null;
    const key = `${bgImageEl.src.length}|${bgImageEl.src.slice(0, 80)}|${state.bgBrightness}`;
    if (bgImageAdjusted && bgImageAdjustedKey === key) return bgImageAdjusted;
    const c = document.createElement('canvas');
    c.width = bgImageEl.naturalWidth;
    c.height = bgImageEl.naturalHeight;
    const cctx = c.getContext('2d', { willReadFrequently: true });
    cctx.drawImage(bgImageEl, 0, 0);
    if (state.bgBrightness !== 100) {
      const f = clamp(state.bgBrightness, 50, 150) / 100;
      const data = cctx.getImageData(0, 0, c.width, c.height);
      const d = data.data;
      for (let i = 0; i < d.length; i += 4) {
        d[i] = clamp(Math.round(d[i] * f), 0, 255);
        d[i + 1] = clamp(Math.round(d[i + 1] * f), 0, 255);
        d[i + 2] = clamp(Math.round(d[i + 2] * f), 0, 255);
      }
      cctx.putImageData(data, 0, 0);
    }
    bgImageAdjusted = c;
    bgImageAdjustedKey = key;
    return c;
  }

  function clear() {
    ctx.save();
    ctx.fillStyle = backgroundFill();
    ctx.fillRect(0, 0, W, H);

    // background image
    if (bgImageEl && bgImageEl.complete && bgImageEl.naturalWidth) {
      drawBgImage();
    }

    // grid
    if (state.showGrid) {
      ctx.strokeStyle = state.darkMode ? 'rgba(148,163,184,0.14)' : 'rgba(100,116,139,0.12)';
      ctx.lineWidth = 1;
      const step = 40;
      for (let x = step; x < W; x += step) {
        ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); ctx.stroke();
      }
      for (let y = step; y < H; y += step) {
        ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke();
      }
    }

    if (state.snap && !state.playing) {
      ctx.fillStyle = state.darkMode ? 'rgba(148,163,184,0.28)' : 'rgba(100,116,139,0.28)';
      for (let x = 0; x <= W; x += 20) {
        for (let y = 0; y <= H; y += 20) ctx.fillRect(x, y, 1.4, 1.4);
      }
    }

    // ground
    if (state.showGround) {
      ctx.strokeStyle = state.darkMode ? '#94a3b8' : '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(40, GROUND_Y + 0.5);
      ctx.lineTo(W - 40, GROUND_Y + 0.5);
      ctx.stroke();
    }

    // border
    ctx.strokeStyle = state.darkMode ? '#2d3d63' : '#dbe3ee';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
    ctx.restore();
  }

  function drawBgImage() {
    const img = getAdjustedBgImage() || bgImageEl;
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const scale = Math.min(W / iw, H / ih);
    const dw = iw * scale, dh = ih * scale;
    const dx = (W - dw) / 2, dy = (H - dh) / 2;
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
  }

  function drawFigure(figure, opts = {}) {
    const { alpha = 1, colorOverride = null, showHandles = false, selected = false, ghost = false } = opts;
    const j = figure.joints;
    const color = colorOverride || figure.color;
    const thickness = figure.thickness || 4;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;

    // limbs
    for (const [a, b] of SEGMENTS) {
      if (b === 'head') continue;
      ctx.beginPath();
      ctx.moveTo(j[a].x, j[a].y);
      ctx.lineTo(j[b].x, j[b].y);
      ctx.stroke();
    }

    // neck
    ctx.beginPath();
    ctx.moveTo(j.neck.x, j.neck.y);
    ctx.lineTo(j.head.x, j.head.y);
    ctx.stroke();

    // head
    const headR = Math.max(8, 14 * (getFigureScale(figure) * 0.6 + 0.4));
    ctx.beginPath();
    ctx.fillStyle = ghost ? 'transparent' : backgroundFill();
    ctx.lineWidth = thickness;
    ctx.arc(j.head.x, j.head.y, headR, 0, Math.PI * 2);
    if (!ghost) ctx.fill();
    ctx.stroke();

    // joints
    ctx.fillStyle = color;
    for (const n of BONE_NAMES) {
      if (n === 'head') continue;
      ctx.beginPath();
      ctx.arc(j[n].x, j[n].y, Math.max(2, thickness * 0.75), 0, Math.PI * 2);
      ctx.fill();
    }

    // handles
    if (showHandles) {
      for (const n of HANDLES) {
        const isRoot = n === 'hip';
        ctx.beginPath();
        ctx.fillStyle = isRoot ? '#f97316' : '#5b82ff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        const r = isRoot ? 7 : 5.5;
        ctx.arc(j[n].x, j[n].y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      if (selected) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(249,115,22,0.22)';
        ctx.lineWidth = 9;
        ctx.arc(j.hip.x, j.hip.y, 11, 0, Math.PI * 2);
        ctx.stroke();
      }
      // name label
      ctx.save();
      ctx.globalAlpha = Math.min(1, alpha + 0.2);
      ctx.font = '11px Inter, system-ui, sans-serif';
      ctx.fillStyle = state.darkMode ? '#7f9dff' : '#334155';
      ctx.textAlign = 'center';
      ctx.fillText(figure.name, j.head.x, j.head.y - Math.max(10, headR + 10));
      ctx.restore();
    }

    ctx.restore();
  }

  function drawProp(prop, opts = {}) {
    const { alpha = null, selected = false, ghost = false } = opts;
    const a = alpha == null ? (prop.opacity ?? 1) : alpha;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(prop.x, prop.y);
    ctx.rotate(((prop.rotation || 0) * Math.PI) / 180);

    const fill = prop.fill || '#ef4444';
    const stroke = prop.stroke || '#1f2937';
    const sw = prop.strokeWidth ?? 2;
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = sw;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const w = prop.w || 60;
    const h = prop.h || 60;

    switch (prop.type) {
      case 'ball': {
        const r = Math.max(4, w / 2);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        if (fill !== 'transparent') ctx.fill();
        if (sw > 0 && stroke !== 'transparent') ctx.stroke();
        // simple highlight
        if (!ghost && fill !== 'transparent') {
          ctx.save();
          ctx.globalAlpha = Math.min(1, a * 0.35);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(-r * 0.3, -r * 0.3, r * 0.35, r * 0.25, -0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        break;
      }
      case 'rect': {
        const rw = w, rh = h || w;
        ctx.beginPath();
        const r = Math.min(10, rw * 0.12, rh * 0.12);
        roundRectPath(ctx, -rw/2, -rh/2, rw, rh, r);
        if (fill !== 'transparent') ctx.fill();
        if (sw > 0 && stroke !== 'transparent') ctx.stroke();
        break;
      }
      case 'triangle': {
        const tw = w, th = h || w;
        ctx.beginPath();
        ctx.moveTo(0, -th/2);
        ctx.lineTo(tw/2, th/2);
        ctx.lineTo(-tw/2, th/2);
        ctx.closePath();
        if (fill !== 'transparent') ctx.fill();
        if (sw > 0 && stroke !== 'transparent') ctx.stroke();
        break;
      }
      case 'freehand': {
        const pts = prop.points || [];
        if (pts.length) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          if (pts.length === 1) ctx.lineTo(pts[0].x + 0.1, pts[0].y + 0.1);
          else for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
          ctx.strokeStyle = stroke !== 'transparent' ? stroke : '#1f2937';
          ctx.lineWidth = Math.max(2, sw || 4);
          ctx.stroke();
        }
        break;
      }
      case 'star': {
        const outer = Math.max(6, w / 2);
        const inner = outer * 0.5;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const ang = -Math.PI / 2 + (i * Math.PI) / 5;
          const rad = i % 2 === 0 ? outer : inner;
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        if (fill !== 'transparent') ctx.fill();
        if (sw > 0 && stroke !== 'transparent') ctx.stroke();
        break;
      }
      case 'line': {
        ctx.beginPath();
        ctx.moveTo(-w/2, 0);
        ctx.lineTo(w/2, 0);
        ctx.strokeStyle = stroke !== 'transparent' ? stroke : '#334155';
        ctx.lineWidth = Math.max(2, sw || 4);
        ctx.stroke();
        break;
      }
      case 'text': {
        const fontSize = Math.max(12, Math.round((h || 40) * 0.8));
        ctx.font = `bold ${fontSize}px Inter, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (fill !== 'transparent') {
          ctx.fillStyle = fill;
          ctx.fillText(prop.text || 'Text', 0, 0);
        }
        if (sw > 0 && stroke !== 'transparent') {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = sw;
          ctx.strokeText(prop.text || 'Text', 0, 0);
        }
        break;
      }
      default: {
        ctx.beginPath(); ctx.arc(0,0,20,0,Math.PI*2); ctx.fill(); ctx.stroke();
      }
    }

    if (selected && !ghost) {
      const bw = w;
      const bh = (prop.type === 'line') ? Math.max(20, sw + 10) : (h || w);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-bw/2 - 6, -bh/2 - 6, bw + 12, bh + 12);
      ctx.setLineDash([]);
      const hx = bw / 2 + 6;
      const hy = prop.type === 'line' ? 0 : bh / 2 + 6;
      ctx.fillStyle = '#2563eb';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.fillRect(hx - 5, hy - 5, 10, 10);
      ctx.strokeRect(hx - 5, hy - 5, 10, 10);
      const ry = -bh / 2 - 18;
      ctx.beginPath();
      ctx.moveTo(0, -bh / 2 - 6);
      ctx.lineTo(0, ry + 7);
      ctx.strokeStyle = '#2563eb';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, ry, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w/2, h/2));
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function draw() {
    clear();

    if (state.onion && !state.playing) {
      const depth = clamp(state.onionDepth || 1, 1, 3);
      for (let d = 1; d <= depth; d++) {
        const fade = Math.pow(0.62, d - 1);
        const prevI = state.currentFrame - d;
        if (prevI >= 0) {
          const prev = state.frames[prevI];
          const a = state.onionOpacity * fade;
          for (const f of (prev.figures || [])) drawFigure(f, { alpha: a, colorOverride: '#3b82f6', showHandles: false, ghost: true });
          for (const p of (prev.props || [])) drawProp(p, { alpha: Math.max(0.04, a * 0.8), ghost: true });
        }
        const nextI = state.currentFrame + d;
        if (nextI < state.frames.length) {
          const next = state.frames[nextI];
          const a = state.onionOpacity * 0.7 * fade;
          for (const f of (next.figures || [])) drawFigure(f, { alpha: a, colorOverride: '#22c55e', showHandles: false, ghost: true });
          for (const p of (next.props || [])) drawProp(p, { alpha: Math.max(0.03, a * 0.7), ghost: true });
        }
      }
    }

    // props (behind figures unless selected? keep order as stored)
    for (const p of (state.props || [])) {
      drawProp(p, { selected: p.id === state.selectedPropId && !state.playing });
    }

    // figures
    for (const f of state.figures) {
      const isSel = f.id === state.selectedFigureId;
      drawFigure(f, { showHandles: !state.playing, selected: isSel });
    }

    // play indicator
    if (state.playing) {
      ctx.save();
      ctx.fillStyle = 'rgba(220, 38, 38, 0.9)';
      ctx.beginPath();
      ctx.arc(W - 24, 24, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // --- Hit testing ---
  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  function propLocalToWorld(prop, lx, ly) {
    const ang = ((prop.rotation || 0) * Math.PI) / 180;
    return {
      x: prop.x + lx * Math.cos(ang) - ly * Math.sin(ang),
      y: prop.y + lx * Math.sin(ang) + ly * Math.cos(ang),
    };
  }

  function worldToLocal(prop, pos) {
    const dx = pos.x - prop.x;
    const dy = pos.y - prop.y;
    const ang = -((prop.rotation || 0) * Math.PI) / 180;
    return {
      x: dx * Math.cos(ang) - dy * Math.sin(ang),
      y: dx * Math.sin(ang) + dy * Math.cos(ang),
    };
  }

  function propBox(prop) {
    const w = prop.w || 60;
    const h = prop.type === 'line'
      ? Math.max(20, (prop.strokeWidth || 4) + 10)
      : (prop.h || w);
    return { hw: w / 2, hh: h / 2 };
  }

  function hitTestPropHandles(pos) {
    const p = selectedProp();
    if (!p || state.playing) return null;
    const { hw, hh } = propBox(p);
    const resize = propLocalToWorld(p, hw + 6, p.type === 'line' ? 0 : hh + 6);
    const rotate = propLocalToWorld(p, 0, -(hh + 18));
    if (dist(pos, resize) <= 10) return { kind: 'prop-handle', propId: p.id, handle: 'resize' };
    if (dist(pos, rotate) <= 10) return { kind: 'prop-handle', propId: p.id, handle: 'rotate' };
    return null;
  }

  function hitTestProp(pos) {
    const props = state.props || [];
    // Check selected prop first, then top-most (end of array) first
    const ordered = [];
    const sel = selectedProp();
    if (sel) ordered.push(sel);
    for (let i = props.length - 1; i >= 0; i--) {
      if (!sel || props[i].id !== sel.id) ordered.push(props[i]);
    }
    for (const p of ordered) {
      if (pointInProp(pos, p)) return { propId: p.id };
    }
    return null;
  }

  function pointInProp(pos, prop) {
    const dx = pos.x - prop.x;
    const dy = pos.y - prop.y;
    const ang = -((prop.rotation || 0) * Math.PI) / 180;
    const lx = dx * Math.cos(ang) - dy * Math.sin(ang);
    const ly = dx * Math.sin(ang) + dy * Math.cos(ang);
    const w = prop.w || 60;
    const h = prop.h || 60;
    if (prop.type === 'freehand') {
      const pts = prop.points || [];
      const tol = Math.max(7, (prop.strokeWidth || 4) / 2 + 5);
      if (pts.length === 1) return Math.hypot(lx - pts[0].x, ly - pts[0].y) <= tol;
      for (let i = 1; i < pts.length; i++) {
        if (pointToSegDist({ x: lx, y: ly }, pts[i - 1], pts[i]) <= tol) return true;
      }
      return false;
    }
    if (prop.type === 'ball') {
      return Math.hypot(lx, ly) <= Math.max(6, w / 2) + 4;
    }
    if (prop.type === 'line') {
      const withinX = Math.abs(lx) <= w / 2 + 6;
      const withinY = Math.abs(ly) <= Math.max(8, (prop.strokeWidth || 4) / 2 + 6);
      return withinX && withinY;
    }
    if (prop.type === 'text') {
      const bh = Math.max(20, h);
      return Math.abs(lx) <= w / 2 + 8 && Math.abs(ly) <= bh / 2 + 8;
    }
    // rect / triangle / star use bounding box
    const bw = w + 10;
    const bh = (h || w) + 10;
    return Math.abs(lx) <= bw / 2 && Math.abs(ly) <= bh / 2;
  }

  function hitTest(pos) {
    const handle = hitTestPropHandles(pos);
    if (handle) return handle;
    const ordered = [];
    const sel = selectedFigure();
    if (sel) ordered.push(sel);
    for (const f of state.figures) if (!sel || f.id !== sel.id) ordered.push(f);

    for (const fig of ordered) {
      for (let i = HANDLES.length - 1; i >= 0; i--) {
        const name = HANDLES[i];
        const j = fig.joints[name];
        const r = name === 'hip' ? 9 : 8;
        if (dist(pos, j) <= r) {
          return { kind: 'figure', figureId: fig.id, joint: name };
        }
      }
    }
    for (const fig of ordered) {
      for (const [a, b] of SEGMENTS) {
        if (pointToSegDist(pos, fig.joints[a], fig.joints[b]) < 7) {
          return { kind: 'figure', figureId: fig.id, joint: null };
        }
      }
      // head
      if (dist(pos, fig.joints.head) <= 16) return { kind: 'figure', figureId: fig.id, joint: 'head' };
    }

    // Props (after figures so figure joints remain easy to grab)
    const propHit = hitTestProp(pos);
    if (propHit) return { kind: 'prop', propId: propHit.propId };

    return null;
  }

  function pointToSegDist(p, a, b) {
    const vx = b.x - a.x, vy = b.y - a.y;
    const wx = p.x - a.x, wy = p.y - a.y;
    const c1 = vx * wx + vy * wy;
    if (c1 <= 0) return dist(p, a);
    const c2 = vx * vx + vy * vy;
    if (c2 <= c1) return dist(p, b);
    const t = c1 / c2;
    return dist(p, { x: a.x + t * vx, y: a.y + t * vy });
  }

  // --- Pointer handling ---
  function onPointerDown(e) {
    if (state.playing) return;
    const pos = canvasPos(e);
    if (state.drawTool) {
      const tool = state.drawTool;
      if (tool === 'text') {
        addDrawnProp(makeDrawnProp('text', pos));
        exitDrawMode();
        return;
      }
      const p = makeDrawnProp(tool, pos);
      state.props = state.props || [];
      state.props.push(p);
      state.selectedPropId = p.id;
      state.activeTarget = 'prop';
      drag = {
        kind: 'draw', tool, propId: p.id, pointerId: e.pointerId,
        start: pos, moved: false, rawPoints: tool === 'freehand' ? [pos] : null,
      };
      canvas.setPointerCapture(e.pointerId);
      commitFrame();
      draw();
      setStatus(`Drawing ${DRAW_NAMES[tool]}`);
      return;
    }
    const hit = hitTest(pos);
    if (hit) {
      if (hit.kind === 'figure') {
        state.selectedFigureId = hit.figureId;
        state.activeTarget = 'figure';
        if (hit.joint) {
          drag = { kind: 'figure', figureId: hit.figureId, joint: hit.joint, pointerId: e.pointerId, moved: false };
          canvas.setPointerCapture(e.pointerId);
          setStatus(`Dragging ${hit.joint}`);
        } else {
          const fig = getFigure(hit.figureId);
          drag = { kind: 'figure', figureId: hit.figureId, joint: null, pointerId: e.pointerId, moved: false, start: pos, origJoints: fig ? clone(fig.joints) : null };
          canvas.setPointerCapture(e.pointerId);
          setStatus(`Selected ${fig ? fig.name : 'figure'}`);
        }
      } else if (hit.kind === 'prop-handle') {
        state.selectedPropId = hit.propId;
        state.activeTarget = 'prop';
        const p = getProp(hit.propId);
        drag = { kind: hit.handle === 'resize' ? 'prop-resize' : 'prop-rotate', propId: hit.propId, pointerId: e.pointerId, moved: false, start: pos, orig: p ? clone(p) : null };
        canvas.setPointerCapture(e.pointerId);
        setStatus(hit.handle === 'resize' ? 'Resize shape' : 'Rotate shape');
      } else if (hit.kind === 'prop') {
        state.selectedPropId = hit.propId;
        state.activeTarget = 'prop';
        drag = { kind: 'prop', propId: hit.propId, pointerId: e.pointerId, moved: false, start: pos, orig: clone(getProp(hit.propId) || {}) };
        canvas.setPointerCapture(e.pointerId);
        const p = getProp(hit.propId);
        setStatus(`Selected ${p ? p.name : 'shape'}`);
      }
      syncUI();
      draw();
    } else {
      setStatus('Ready');
    }
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const pos = canvasPos(e);

    if (drag.kind === 'draw') {
      const prop = getProp(drag.propId);
      if (!prop) return;
      const tool = drag.tool;
      const dx = pos.x - drag.start.x;
      const dy = pos.y - drag.start.y;
      if (tool === 'freehand') {
        const raw = drag.rawPoints || (drag.rawPoints = [drag.start]);
        const last = raw[raw.length - 1];
        if (!last || Math.hypot(pos.x - last.x, pos.y - last.y) >= 1.5) {
          raw.push(pos);
          let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
          for (const pt of raw) {
            minX = Math.min(minX, pt.x); maxX = Math.max(maxX, pt.x);
            minY = Math.min(minY, pt.y); maxY = Math.max(maxY, pt.y);
          }
          const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
          prop.x = cx; prop.y = cy;
          prop.w = Math.max(8, maxX - minX);
          prop.h = Math.max(8, maxY - minY);
          prop.points = raw.map(pt => ({ x: pt.x - cx, y: pt.y - cy }));
          drag.moved = true;
        }
      } else {
        let cx, cy, w, h;
        if (tool === 'circle') {
          cx = drag.start.x + dx / 2; cy = drag.start.y + dy / 2;
          w = Math.hypot(dx, dy) * 2; h = w;
        } else if (tool === 'square') {
          const side = Math.max(Math.abs(dx), Math.abs(dy));
          cx = drag.start.x + Math.sign(dx || 1) * side / 2;
          cy = drag.start.y + Math.sign(dy || 1) * side / 2;
          w = side; h = side;
        } else {
          cx = drag.start.x + dx / 2; cy = drag.start.y + dy / 2;
          w = Math.abs(dx);
          h = tool === 'rectangle' ? Math.abs(dy) : Math.abs(dy || dx);
        }
        prop.x = cx; prop.y = cy;
        prop.w = clamp(w, 6, 800); prop.h = clamp(h, 6, 800);
        drag.moved = drag.moved || Math.hypot(dx, dy) > 2;
      }
      commitFrame();
      draw();
      return;
    }

    if (drag.kind === 'figure') {
      const fig = getFigure(drag.figureId);
      if (!fig) return;
      if (drag.joint) {
        moveJoint(fig, drag.joint, pos.x, pos.y);
        if (drag.joint === 'hip' && state.snap) {
          const sx = Math.round(fig.joints.hip.x / 20) * 20 - fig.joints.hip.x;
          const sy = Math.round(fig.joints.hip.y / 20) * 20 - fig.joints.hip.y;
          for (const n of BONE_NAMES) {
            fig.joints[n].x += sx;
            fig.joints[n].y += sy;
          }
        }
        drag.moved = true;
        commitFrame();
        draw();
        syncInspectorLive();
      } else if (drag.start && drag.origJoints) {
        let dx = pos.x - drag.start.x;
        let dy = pos.y - drag.start.y;
        if (e.shiftKey) {
          if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0;
        }
        for (const n of BONE_NAMES) {
          fig.joints[n] = { x: drag.origJoints[n].x + dx, y: drag.origJoints[n].y + dy };
        }
        if (state.snap) {
          const hx = Math.round(fig.joints.hip.x / 20) * 20;
          const hy = Math.round(fig.joints.hip.y / 20) * 20;
          const sx = hx - fig.joints.hip.x;
          const sy = hy - fig.joints.hip.y;
          for (const n of BONE_NAMES) {
            fig.joints[n].x += sx;
            fig.joints[n].y += sy;
          }
        }
        drag.moved = Math.abs(dx) > 0.4 || Math.abs(dy) > 0.4;
        commitFrame();
        draw();
      }
    } else if (drag.kind === 'prop') {
      const prop = getProp(drag.propId);
      if (!prop || !drag.start || !drag.orig) return;
      let dx = pos.x - drag.start.x;
      let dy = pos.y - drag.start.y;
      if (e.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0;
      }
      let x = (drag.orig.x || 0) + dx;
      let y = (drag.orig.y || 0) + dy;
      if (state.snap) {
        x = Math.round(x / 20) * 20;
        y = Math.round(y / 20) * 20;
      }
      prop.x = x;
      prop.y = y;
      drag.moved = true;
      commitFrame();
      draw();
      syncPropInspectorLive();
    } else if (drag.kind === 'prop-resize') {
      const prop = getProp(drag.propId);
      if (!prop) return;
      if (prop.type === 'freehand') {
        const orig = drag.orig || prop;
        const startLocal = drag.start ? worldToLocal(orig, drag.start) : { x: (orig.w || 20) / 2 + 6 };
        const startX = Math.max(1, Math.abs(startLocal.x));
        const ratio = clamp(Math.abs(worldToLocal(orig, pos).x) / startX, 0.15, 6);
        prop.points = (orig.points || []).map(pt => ({ x: pt.x * ratio, y: pt.y * ratio }));
        prop.w = clamp((orig.w || 10) * ratio, 10, 600);
        prop.h = clamp((orig.h || 10) * ratio, 10, 600);
        drag.moved = true;
        commitFrame();
        draw();
        syncPropInspectorLive();
        return;
      }
      const local = worldToLocal(prop, pos);
      if (prop.type === 'ball' || prop.type === 'star') {
        const s = clamp(Math.hypot(local.x, local.y) * 2, 10, 400);
        prop.w = s; prop.h = s;
      } else if (prop.type === 'line') {
        prop.w = clamp(Math.abs(local.x) * 2, 20, 800);
      } else if (prop.type === 'text') {
        prop.w = clamp(Math.abs(local.x) * 2, 40, 520);
        prop.h = clamp(Math.abs(local.y) * 2, 18, 220);
      } else {
        let w = Math.abs(local.x) * 2;
        let h = Math.abs(local.y) * 2;
        if (e.shiftKey && drag.orig && drag.orig.w) {
          h = w * ((drag.orig.h || drag.orig.w) / drag.orig.w);
        }
        prop.w = clamp(w, 10, 520);
        prop.h = clamp(h, 10, 520);
      }
      drag.moved = true;
      commitFrame();
      draw();
      syncPropInspectorLive();
    } else if (drag.kind === 'prop-rotate') {
      const prop = getProp(drag.propId);
      if (!prop) return;
      const ang = Math.atan2(pos.y - prop.y, pos.x - prop.x);
      let deg = ang * 180 / Math.PI + 90;
      deg = ((deg + 180) % 360 + 360) % 360 - 180;
      if (e.shiftKey || state.snap) deg = Math.round(deg / 15) * 15;
      prop.rotation = Math.round(deg);
      drag.moved = true;
      commitFrame();
      draw();
      syncPropInspectorLive();
    }
  }

  function endDrag(e) {
    if (!drag) return;
    if (e && e.pointerId !== undefined && e.pointerId !== drag.pointerId) return;
    const didMove = drag.moved;
    const kind = drag.kind;
    const propId = drag.propId;
    drag = null;
    commitFrame();
    if (kind === 'draw') {
      const p = getProp(propId);
      const tooSmall = !p || (p.type === 'freehand'
        ? (p.points || []).length < 2
        : (p.w || 0) < 6 || (p.h || 0) < 6);
      if (tooSmall) {
        if (p) {
          state.props = (state.props || []).filter(x => x.id !== p.id);
          const frame = state.frames[state.currentFrame];
          if (frame) frame.props = (frame.props || []).filter(x => x.id !== p.id);
          state.selectedPropId = state.props.length ? state.props[state.props.length - 1].id : null;
        }
        commitFrame();
        syncUI();
        draw();
        setStatus('Drawing cancelled');
        return;
      }
      captureHistory('draw');
      syncUI();
      draw();
      setStatus(`${p.name} drawn`);
      return;
    }
    if (didMove) {
      const label = kind === 'prop' ? 'prop-move' : kind === 'prop-resize' ? 'prop-size' : kind === 'prop-rotate' ? 'prop-rotate' : 'pose';
      captureHistory(label);
      setStatus(kind === 'prop' ? 'Shape moved' : kind === 'prop-resize' ? 'Shape resized' : kind === 'prop-rotate' ? 'Shape rotated' : 'Pose updated');
    }
    syncUI();
    draw();
  }

  // --- Frame operations ---
  function addFrame(opts = {}) {
    if (state.playing) return;
    commitFrame();
    const newFrame = { figures: clone(state.figures), props: clone(state.props || []) };
    state.frames.splice(state.currentFrame + 1, 0, newFrame);
    state.currentFrame++;
    loadFrame(state.currentFrame);
    captureHistory('add-frame');
    if (!opts.silent) toast('Frame added');
  }

  function duplicateFrame() {
    addFrame({ silent: true });
    toast('Frame duplicated');
  }

  function deleteFrame() {
    if (state.playing) return;
    if (state.frames.length <= 1) { toast('The last frame stays'); return; }
    state.frames.splice(state.currentFrame, 1);
    if (state.currentFrame >= state.frames.length) state.currentFrame = state.frames.length - 1;
    loadFrame(state.currentFrame);
    captureHistory('delete-frame');
    toast('Frame deleted');
  }

  function clearFrame() {
    if (state.playing) return;
    // Reset all figures in current frame to default pose at their hip positions
    for (const fig of state.figures) {
      const hip = { ...fig.joints.hip };
      const fresh = defaultPose(hip.x, GROUND_Y);
      // keep vertical offset relative to hip
      const dy = hip.y - fresh.hip.y;
      for (const n of BONE_NAMES) {
        fig.joints[n] = { x: fresh[n].x, y: fresh[n].y + dy };
      }
    }
    commitFrame();
    captureHistory('clear-frame');
    syncUI();
    draw();
    toast('Pose reset on this frame');
  }

  function easeT(t, mode) {
    if (mode === 'in') return t * t;
    if (mode === 'out') return 1 - (1 - t) * (1 - t);
    if (mode === 'linear') return t;
    return t * t * (3 - 2 * t);
  }

  function tweenFrames(count, mode) {
    if (state.playing) return;
    if (state.currentFrame >= state.frames.length - 1) {
      toast('In-betweens need a frame after this one');
      return;
    }
    commitFrame();
    const a = state.frames[state.currentFrame];
    const b = state.frames[state.currentFrame + 1];
    const mids = [];
    for (let k = 1; k <= count; k++) {
      const t = easeT(k / (count + 1), mode);
      const figures = (a.figures || []).map(fa => {
        const fb = (b.figures || []).find(x => x.id === fa.id);
        const fig = clone(fa);
        if (fb && fb.joints && fig.joints) {
          for (const n of BONE_NAMES) {
            if (!fa.joints[n] || !fb.joints[n]) continue;
            fig.joints[n] = {
              x: fa.joints[n].x + (fb.joints[n].x - fa.joints[n].x) * t,
              y: fa.joints[n].y + (fb.joints[n].y - fa.joints[n].y) * t,
            };
          }
        }
        return fig;
      });
      const props = (a.props || []).map(pa => {
        const pb = (b.props || []).find(x => x.id === pa.id);
        const p = clone(pa);
        if (pb) {
          p.x = pa.x + (pb.x - pa.x) * t;
          p.y = pa.y + (pb.y - pa.y) * t;
          p.w = pa.w + (pb.w - pa.w) * t;
          p.h = pa.h + (pb.h - pa.h) * t;
          let dr = (pb.rotation || 0) - (pa.rotation || 0);
          while (dr > 180) dr -= 360;
          while (dr < -180) dr += 360;
          p.rotation = (pa.rotation || 0) + dr * t;
        }
        return p;
      });
      mids.push({ figures, props });
    }
    state.frames.splice(state.currentFrame + 1, 0, ...mids);
    loadFrame(state.currentFrame + 1);
    captureHistory('tween');
    toast(`Added ${count} in-between frame${count === 1 ? '' : 's'}`);
  }

  function holdFrames(count) {
    if (state.playing) return;
    commitFrame();
    const copies = [];
    for (let i = 0; i < count; i++) copies.push(clone(state.frames[state.currentFrame]));
    state.frames.splice(state.currentFrame + 1, 0, ...copies);
    loadFrame(state.currentFrame);
    captureHistory('hold');
    toast(`Held this drawing for ${count + 1} frames`);
  }

  function reverseFrames() {
    if (state.playing) return;
    if (state.frames.length < 2) { toast('Add another frame first'); return; }
    commitFrame();
    state.frames.reverse();
    state.currentFrame = state.frames.length - 1 - state.currentFrame;
    loadFrame(state.currentFrame);
    captureHistory('reverse');
    toast('Frames reversed');
  }

  function pingPongFrames() {
    if (state.playing) return;
    if (state.frames.length < 3) { toast('Ping-pong needs at least 3 frames'); return; }
    commitFrame();
    const back = clone(state.frames.slice(1, -1)).reverse();
    state.frames = state.frames.concat(back);
    loadFrame(state.currentFrame);
    captureHistory('pingpong');
    toast('Return trip added');
  }

  function applyPreset(kind) {
    if (state.playing) return;
    const fig = selectedFigure();
    if (!fig) { toast('Select a figure first'); return; }
    const poses = presetPoses(kind, fig.joints.hip.x).map(j => scaleJointsAroundHip(j, getFigureScale(fig)));
    if (!poses.length) return;
    const figuresTemplate = state.figures.map(f => clone(f));
    const propsTemplate = clone(state.props || []);
    state.frames = poses.map(joints => ({
      figures: figuresTemplate.map(f => {
        const c = clone(f);
        if (c.id === fig.id) c.joints = joints;
        return c;
      }),
      props: clone(propsTemplate),
    }));
    state.currentFrame = 0;
    loadFrame(0);
    captureHistory('preset');
    const labels = { walk: 'Walk cycle', run: 'Run cycle', wave: 'Wave', jump: 'Jump' };
    toast(`${labels[kind] || 'Preset'} ready. Press space to play.`);
  }

  function rotateSelected(deg) {
    if (state.playing) return;
    const fig = selectedFigure();
    if (!fig) return;
    const rad = deg * Math.PI / 180;
    const c = fig.joints.hip;
    const cs = Math.cos(rad), sn = Math.sin(rad);
    for (const n of BONE_NAMES) {
      if (n === 'hip') continue;
      const dx = fig.joints[n].x - c.x;
      const dy = fig.joints[n].y - c.y;
      fig.joints[n] = { x: c.x + dx * cs - dy * sn, y: c.y + dx * sn + dy * cs };
    }
    commitFrame();
    captureHistory('rotate');
    syncUI();
    draw();
    toast(deg > 0 ? 'Rotated right 15°' : 'Rotated left 15°');
  }

  function nudgeSelection(dx, dy) {
    if (state.playing) return;
    if (state.activeTarget === 'prop' && selectedProp()) {
      const p = selectedProp();
      p.x += dx;
      p.y += dy;
    } else {
      const fig = selectedFigure();
      if (!fig) return;
      for (const n of BONE_NAMES) {
        fig.joints[n].x += dx;
        fig.joints[n].y += dy;
      }
    }
    nudgeDirty = true;
    commitFrame();
    draw();
    syncInspectorLive();
    syncPropInspectorLive();
    scheduleAutosave();
  }

  function goToFrame(i) {
    if (i < 0 || i >= state.frames.length) return;
    commitFrame();
    loadFrame(i);
  }

  // --- Playback ---
  function updatePlayButtons() {
    const label = state.playing ? '⏸ Pause' : '▶ Play';
    const mini = state.playing ? '⏸' : '▶';
    const b1 = document.getElementById('btn-play');
    const b2 = document.getElementById('btn-play-mini');
    const bp = document.getElementById('btn-present-play');
    if (b1) { b1.textContent = label; b1.classList.toggle('playing', state.playing); }
    if (b2) { b2.textContent = mini; b2.classList.toggle('playing', state.playing); b2.title = state.playing ? 'Pause' : 'Play'; }
    if (bp) { bp.textContent = state.playing ? '⏸ Pause' : '▶ Play'; bp.classList.toggle('playing', state.playing); bp.title = state.playing ? 'Pause' : 'Play'; }
  }

  function setStageMaximized(on) {
    on = !!on;
    document.body.classList.toggle('stage-maximized', on);
    document.getElementById('btn-stage-maximize')?.classList.toggle('hidden', on);
    document.getElementById('btn-stage-minimize')?.classList.toggle('hidden', !on);
    document.getElementById('present-bar')?.classList.toggle('hidden', !on);
    if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else if (!on && document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    setTimeout(draw, 60);
    setStatus(on ? 'Stage maximized — press M or Esc to restore' : 'Stage minimized');
  }

  function toggleStageMaximize() {
    setStageMaximized(!document.body.classList.contains('stage-maximized'));
  }

  function stopPlayback() {
    state.playing = false;
    if (playTimer) { clearInterval(playTimer); playTimer = null; }
    updatePlayButtons();
    if (state.frames.length) syncUI();
    draw();
  }

  function startPlayback() {
    if (state.frames.length < 2) { setStatus('Add more frames to play'); return; }
    commitFrame();
    state.playing = true;
    updatePlayButtons();
    scheduleTick();
    draw();
  }

  function scheduleTick() {
    if (playTimer) clearInterval(playTimer);
    playTimer = setInterval(() => {
      let next = state.currentFrame + 1;
      if (next >= state.frames.length) {
        if (state.loop) next = 0;
        else { stopPlayback(); setStatus('Playback finished'); return; }
      }
      state.currentFrame = next;
      state.figures = clone(state.frames[state.currentFrame].figures);
      state.props = clone(state.frames[state.currentFrame].props || []);
      if (!state.figures.find(f => f.id === state.selectedFigureId)) {
        state.selectedFigureId = state.figures[0] ? state.figures[0].id : null;
      }
      if (!state.props.find(p => p.id === state.selectedPropId)) {
        state.selectedPropId = state.props[0] ? state.props[0].id : null;
      }
      updateFrameChrome();
      draw();
    }, 1000 / clamp(state.fps, 1, 60));
  }

  function togglePlay() {
    if (state.playing) { stopPlayback(); setStatus('Paused'); }
    else { startPlayback(); if (state.playing) setStatus('Playing'); }
  }

  // --- Figure operations ---
  function randomColor() {
    const colors = ['#1f2937', '#dc2626', '#2563eb', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#be185d'];
    return colors[state.figures.length % colors.length];
  }

  // --- Draw tool ---
  const DRAW_NAMES = {
    freehand: 'Freehand', circle: 'Circle', square: 'Square',
    rectangle: 'Rectangle', triangle: 'Triangle', text: 'Text',
  };

  function setDrawTool(tool) {
    state.drawTool = tool;
    if (!tool) { exitDrawMode(); return; }
    document.getElementById('draw-palette')?.classList.remove('hidden');
    document.querySelectorAll('.draw-opt').forEach(btn => btn.classList.toggle('active', btn.dataset.draw === tool));
    const textRow = document.getElementById('draw-text-row');
    if (textRow) textRow.classList.toggle('hidden', tool !== 'text');
    const hint = document.getElementById('draw-hint');
    if (hint) hint.textContent = tool === 'text' ? 'Click on the canvas to place text' : tool === 'freehand' ? 'Drag to draw freehand' : 'Drag on the canvas to draw';
    document.getElementById('btn-draw-menu')?.classList.add('active-toggle');
    canvas.style.cursor = 'crosshair';
    if (tool === 'text') document.getElementById('draw-text')?.focus();
    setStatus(`${DRAW_NAMES[tool]} tool active`);
  }

  function exitDrawMode() {
    state.drawTool = null;
    document.getElementById('draw-palette')?.classList.add('hidden');
    document.querySelectorAll('.draw-opt').forEach(b => b.classList.remove('active'));
    document.getElementById('btn-draw-menu')?.classList.remove('active-toggle');
    canvas.style.cursor = '';
    setStatus('Move / Pose mode');
  }

  function toggleDrawPalette() {
    const palette = document.getElementById('draw-palette');
    if (palette && !palette.classList.contains('hidden')) exitDrawMode();
    else setDrawTool('freehand');
  }

  function makeDrawnProp(tool, pos) {
    const shapeType = tool === 'circle' ? 'ball'
      : (tool === 'square' || tool === 'rectangle') ? 'rect'
      : tool === 'triangle' ? 'triangle'
      : tool === 'text' ? 'text' : 'freehand';
    const p = makeProp(shapeType, pos.x, pos.y);
    p.name = DRAW_NAMES[tool] || 'Drawing';
    p.stroke = state.drawColor || '#1f2937';
    p.strokeWidth = Number(state.drawThickness) || 4;
    p.fill = 'transparent';
    if (tool === 'text') {
      const input = document.getElementById('draw-text');
      p.text = (input ? input.value : 'Hello').trim() || 'Text';
      p.fill = state.drawColor || '#1f2937';
      p.stroke = 'transparent';
      p.strokeWidth = 0;
      p.w = clamp(Math.max(90, p.text.length * 15), 90, 460);
      p.h = 46;
    }
    if (tool === 'freehand') p.points = [{ x: 0, y: 0 }];
    return p;
  }

  function addDrawnProp(p) {
    state.props = state.props || [];
    state.props.push(p);
    state.selectedPropId = p.id;
    state.activeTarget = 'prop';
    commitFrame();
    captureHistory('draw');
    syncUI();
    draw();
    setStatus(`${p.name} added`);
  }

  // --- Prop/shape operations ---
  function addProp(type) {
    if (state.playing) return;
    const p = makeProp(type, W / 2 + (Math.random() * 40 - 20), H / 2 + (Math.random() * 40 - 20));
    // Make names unique-ish
    const count = (state.props || []).filter(x => x.type === type).length + 1;
    p.name = p.name + ' ' + count;
    state.props = state.props || [];
    state.props.push(p);
    state.selectedPropId = p.id;
    commitFrame();
    captureHistory('add-prop');
    syncUI();
    draw();
    setStatus(`${p.name} added`);
  }

  function deleteProp() {
    if (state.playing) return;
    const prop = selectedProp();
    if (!prop) { setStatus('No shape selected'); return; }
    const id = prop.id;
    for (const frame of state.frames) frame.props = (frame.props || []).filter(p => p.id !== id);
    state.props = (state.props || []).filter(p => p.id !== id);
    state.selectedPropId = state.props.length ? state.props[state.props.length - 1].id : null;
    commitFrame();
    captureHistory('delete-prop');
    syncUI();
    draw();
    setStatus('Shape deleted');
  }

  function duplicateProp() {
    if (state.playing) return;
    const prop = selectedProp();
    if (!prop) { setStatus('No shape selected'); return; }
    const copy = clone(prop);
    copy.id = uid();
    copy.name = prop.name + ' copy';
    copy.x += 20; copy.y += 20;
    for (const frame of state.frames) {
      frame.props = frame.props || [];
      const src = frame.props.find(p => p.id === prop.id);
      if (src) {
        const c = clone(src); c.id = copy.id; c.name = copy.name; c.x += 20; c.y += 20; frame.props.push(c);
      } else {
        frame.props.push(clone(copy));
      }
    }
    // ensure current state reflects current frame
    state.props = clone(state.frames[state.currentFrame].props || []);
    state.selectedPropId = copy.id;
    commitFrame();
    captureHistory('dup-prop');
    syncUI(); draw();
    setStatus('Shape duplicated');
  }

  function bringPropFront() {
    if (state.playing) return;
    const prop = selectedProp(); if (!prop) return;
    const moveToEnd = (arr) => { const i = arr.findIndex(p => p.id === prop.id); if (i >= 0) { const [x] = arr.splice(i,1); arr.push(x); } };
    moveToEnd(state.props);
    for (const frame of state.frames) { frame.props = frame.props || []; moveToEnd(frame.props); }
    commitFrame(); captureHistory('reorder-prop'); syncUI(); draw(); setStatus('Shape brought to front');
  }
  function sendPropBack() {
    if (state.playing) return;
    const prop = selectedProp(); if (!prop) return;
    const moveToStart = (arr) => { const i = arr.findIndex(p => p.id === prop.id); if (i >= 0) { const [x] = arr.splice(i,1); arr.unshift(x); } };
    moveToStart(state.props);
    for (const frame of state.frames) { frame.props = frame.props || []; moveToStart(frame.props); }
    commitFrame(); captureHistory('reorder-prop'); syncUI(); draw(); setStatus('Shape sent to back');
  }

  function updatePropProperty(propName, value) {
    const prop = selectedProp(); if (!prop) return;
    prop[propName] = value;
    for (const frame of state.frames) {
      frame.props = frame.props || [];
      const p = frame.props.find(x => x.id === prop.id);
      if (p) p[propName] = value;
    }
    commitFrame();
    syncUI();
    draw();
    scheduleAutosave();
  }

  function addFigure() {
    if (state.playing) return;
    const n = state.figures.length + 1;
    const offset = (n - 1) * 50;
    const fig = makeFigure(`Figure ${n}`, clamp(W / 2 - 140 + offset, 120, W - 120), GROUND_Y, randomColor());
    for (const frame of state.frames) frame.figures.push(clone(fig));
    state.figures.push(clone(fig));
    state.selectedFigureId = fig.id;
    commitFrame();
    captureHistory('add-figure');
    syncUI();
    draw();
    setStatus(`Added ${fig.name}`);
  }

  async function deleteFigure() {
    if (state.playing) return;
    if (state.figures.length <= 1) { toast('The last figure stays'); return; }
    const current = selectedFigure();
    const ok = await openModal({
      title: `Delete ${current ? current.name : 'figure'}?`,
      body: 'It is removed from every frame. Undo brings it back.',
      okText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    const idx = state.figures.findIndex(f => f.id === state.selectedFigureId);
    if (idx < 0) return;
    const id = state.figures[idx].id;
    const name = state.figures[idx].name;
    for (const frame of state.frames) frame.figures = frame.figures.filter(f => f.id !== id);
    state.figures = state.figures.filter(f => f.id !== id);
    state.selectedFigureId = state.figures[Math.max(0, idx - 1)] ? state.figures[Math.max(0, idx - 1)].id : (state.figures[0]?.id || null);
    commitFrame();
    captureHistory('delete-figure');
    syncUI();
    draw();
    toast(`Deleted ${name}`);
  }

  function resetPose() {
    if (state.playing) return;
    const fig = selectedFigure();
    if (!fig) return;
    const hip = { ...fig.joints.hip };
    const fresh = defaultPose(hip.x, GROUND_Y);
    const dy = hip.y - fresh.hip.y;
    for (const n of BONE_NAMES) fig.joints[n] = { x: fresh[n].x, y: fresh[n].y + dy };
    commitFrame();
    captureHistory('reset-pose');
    syncUI();
    draw();
    setStatus('Pose reset');
  }

  function updateFigureProperty(prop, value) {
    const fig = selectedFigure();
    if (!fig) return;
    fig[prop] = value;
    for (const frame of state.frames) {
      const f = frame.figures.find(x => x.id === fig.id);
      if (f) f[prop] = value;
    }
    commitFrame();
    syncUI();
    draw();
    scheduleAutosave();
  }

  async function renameSelectedFigure() {
    const fig = selectedFigure();
    if (!fig) return;
    const res = await openModal({
      title: 'Rename figure',
      body: 'The name sits above the head while you are editing.',
      input: true,
      value: fig.name,
      okText: 'Rename',
    });
    if (!res) return;
    const trimmed = String(res.input || '').trim().slice(0, 40);
    if (!trimmed) return;
    fig.name = trimmed;
    for (const frame of state.frames) {
      const f = frame.figures.find(x => x.id === fig.id);
      if (f) f.name = trimmed;
    }
    commitFrame();
    captureHistory('rename');
    syncUI();
    draw();
  }

  function bringToFront() {
    if (state.playing) return;
    const fig = selectedFigure();
    if (!fig) return;
    const moveToEnd = (arr) => {
      const i = arr.findIndex(f => f.id === fig.id);
      if (i >= 0) { const [x] = arr.splice(i, 1); arr.push(x); }
    };
    moveToEnd(state.figures);
    for (const frame of state.frames) moveToEnd(frame.figures);
    commitFrame();
    captureHistory('reorder');
    syncUI(); draw(); setStatus('Brought to front');
  }

  function sendToBack() {
    if (state.playing) return;
    const fig = selectedFigure();
    if (!fig) return;
    const moveToStart = (arr) => {
      const i = arr.findIndex(f => f.id === fig.id);
      if (i >= 0) { const [x] = arr.splice(i, 1); arr.unshift(x); }
    };
    moveToStart(state.figures);
    for (const frame of state.frames) moveToStart(frame.figures);
    commitFrame();
    captureHistory('reorder');
    syncUI(); draw(); setStatus('Sent to back');
  }

  function scaleSelected(factor) {
    if (state.playing) return;
    const fig = selectedFigure();
    if (!fig) return;
    scaleFigure(fig, factor);
    commitFrame();
    captureHistory('scale');
    syncUI(); draw();
    setStatus(factor > 1 ? 'Figure maximized' : 'Figure minimized');
  }

  function setSelectedScale(targetScale) {
    if (state.playing) return;
    const fig = selectedFigure();
    if (!fig) return;
    const current = getFigureScale(fig) || 1;
    const factor = targetScale / current;
    if (Math.abs(factor - 1) < 0.01) return;
    scaleFigure(fig, factor);
    commitFrame();
    draw();
    syncInspectorLive();
  }

  function applyBendToSelected(amount) {
    if (state.playing) return;
    const fig = selectedFigure();
    if (!fig) return;
    // Bend works relative to a fresh/reset limb baseline at the same hip position.
    // Capture hip and shoulder/hip anchors, reset to default, then apply bend.
    const hip = { ...fig.joints.hip };
    // Store full pose as baseline? Easier: apply bend as a delta from current pose by resetting arms/legs only.
    // We'll compute from default pose translated to current hip, then apply bend.
    const base = defaultPose(hip.x, GROUND_Y);
    const dy = hip.y - base.hip.y;
    for (const n of BONE_NAMES) fig.joints[n] = { x: base[n].x, y: base[n].y + dy };
    if (amount !== 0) bendFigure(fig, amount);
    commitFrame();
    draw();
    syncInspectorLive();
  }

  function copyPose() {
    const fig = selectedFigure();
    if (!fig) return;
    copiedPose = { joints: clone(fig.joints), thickness: fig.thickness, color: fig.color };
    setStatus('Pose copied');
  }

  function pastePose() {
    if (state.playing) return;
    const fig = selectedFigure();
    if (!fig || !copiedPose) { setStatus('No pose copied'); return; }
    // Paste pose but keep the target figure's current hip position
    const targetHip = { ...fig.joints.hip };
    const srcHip = copiedPose.joints.hip;
    const dx = targetHip.x - srcHip.x;
    const dy = targetHip.y - srcHip.y;
    for (const n of BONE_NAMES) {
      fig.joints[n] = { x: copiedPose.joints[n].x + dx, y: copiedPose.joints[n].y + dy };
    }
    commitFrame();
    captureHistory('paste-pose');
    syncUI();
    draw();
    setStatus('Pose pasted');
  }

  function flipPose() {
    if (state.playing) return;
    const fig = selectedFigure();
    if (!fig) return;
    flipFigure(fig);
    commitFrame();
    captureHistory('flip-pose');
    syncUI();
    draw();
    setStatus('Pose flipped');
  }

  function centerFigure() {
    if (state.playing) return;
    const fig = selectedFigure();
    if (!fig) return;
    moveFigureTo(fig, W / 2, fig.joints.hip.y);
    commitFrame();
    captureHistory('center');
    syncUI(); draw(); setStatus('Figure centered');
  }

  // --- UI sync ---
  function syncUI() {
    document.getElementById('current-frame-num').textContent = state.currentFrame + 1;
    document.getElementById('total-frame-num').textContent = state.frames.length;
    document.getElementById('fps-value').textContent = state.fps;
    const fb = document.getElementById('fps-value-bottom'); if (fb) fb.textContent = state.fps;
    document.getElementById('fps').value = state.fps;
    const ob = document.getElementById('btn-onion'); if (ob) ob.textContent = `Onion: ${state.onion ? 'On' : 'Off'}`;
    document.getElementById('onion-skin').checked = state.onion;
    document.getElementById('onion-opacity').value = Math.round(state.onionOpacity * 100);
    document.getElementById('onion-opacity-value').textContent = Math.round(state.onionOpacity * 100);
    document.getElementById('loop').checked = state.loop;
    document.getElementById('bg-color').value = state.bgColor;
    document.getElementById('show-ground').checked = state.showGround;
    document.getElementById('show-grid').checked = state.showGrid;
    document.getElementById('dark-mode').checked = state.darkMode;

    const sel = selectedFigure();
    document.getElementById('selected-figure-name').textContent = sel ? sel.name : 'None';
    document.getElementById('figure-color').value = sel ? sel.color : '#1f2937';
    document.getElementById('figure-thickness').value = sel ? sel.thickness : 4;
    document.getElementById('thickness-value').textContent = sel ? sel.thickness : 4;
    document.getElementById('figure-color').disabled = !sel;
    document.getElementById('figure-thickness').disabled = !sel;

    syncInspectorLive();
    syncPropInspector();
    renderTimeline();
    renderFigureList();
    renderPropList();
    updateUndoRedoButtons();
    updateAutosaveButton();
    updateFrameChrome();
    updateSnapButton();
    syncSettingsUI();
  }

  function syncInspectorLive() {
    const sel = selectedFigure();
    const scalePct = sel ? Math.round(getFigureScale(sel) * 100) : 100;
    const scaleEl = document.getElementById('figure-scale');
    const scaleVal = document.getElementById('scale-value');
    if (scaleEl) scaleEl.value = clamp(scalePct, 40, 220);
    if (scaleVal) scaleVal.textContent = clamp(scalePct, 40, 220);
  }

  function syncPropInspector() {
    const p = selectedProp();
    const nameEl = document.getElementById('selected-prop-name');
    if (nameEl) nameEl.textContent = p ? p.name : 'None';
    const fill = document.getElementById('prop-fill');
    const stroke = document.getElementById('prop-stroke');
    const size = document.getElementById('prop-size');
    const rot = document.getElementById('prop-rotation');
    if (fill) { fill.value = (p && p.fill && p.fill !== 'transparent') ? p.fill : '#ef4444'; fill.disabled = !p; }
    if (stroke) { stroke.value = (p && p.stroke && p.stroke !== 'transparent') ? p.stroke : '#1f2937'; stroke.disabled = !p; }
    if (size) { size.value = p ? Math.round(p.w || 60) : 60; size.disabled = !p; }
    if (rot) { rot.value = p ? Math.round(p.rotation || 0) : 0; rot.disabled = !p; }
    const sv = document.getElementById('prop-size-value'); if (sv) sv.textContent = p ? Math.round(p.w || 60) : 60;
    const rv = document.getElementById('prop-rot-value'); if (rv) rv.textContent = p ? Math.round(p.rotation || 0) : 0;
  }
  function syncPropInspectorLive() { syncPropInspector(); }

  function renderTimeline() {
    const tl = document.getElementById('timeline');
    tl.innerHTML = '';
    state.frames.forEach((frame, i) => {
      const div = document.createElement('div');
      div.className = 'frame-thumb' + (i === state.currentFrame ? ' active' : '');
      div.title = `Frame ${i + 1} (${frame.figures.length} figure${frame.figures.length === 1 ? '' : 's'})`;
      div.innerHTML = `<span class="thumb-num">${i + 1}</span><span class="thumb-dot"></span>`;
      div.addEventListener('click', () => { if (!state.playing) goToFrame(i); });
      tl.appendChild(div);
    });
    const active = tl.querySelector('.active');
    if (active) active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function renderFigureList() {
    const list = document.getElementById('figure-list');
    list.innerHTML = '';
    state.figures.forEach(fig => {
      const li = document.createElement('li');
      li.className = fig.id === state.selectedFigureId ? 'active' : '';
      li.innerHTML = `<span class="fig-swatch" style="background:${escapeHtml(fig.color)}"></span><span class="fig-name">${escapeHtml(fig.name)}</span>`;
      li.addEventListener('click', () => {
        state.selectedFigureId = fig.id;
        syncUI();
        draw();
      });
      li.addEventListener('dblclick', () => {
        state.selectedFigureId = fig.id;
        syncUI();
        draw();
        renameSelectedFigure();
      });
      list.appendChild(li);
    });
  }

  function renderPropList() {
    const list = document.getElementById('prop-list');
    if (!list) return;
    list.innerHTML = '';
    (state.props || []).forEach(prop => {
      const li = document.createElement('li');
      li.className = prop.id === state.selectedPropId ? 'active' : '';
      const swatch = (prop.fill && prop.fill !== 'transparent') ? prop.fill : (prop.stroke || '#999');
      li.innerHTML = `<span class="fig-swatch" style="background:${escapeHtml(swatch)}"></span><span class="fig-name">${escapeHtml(prop.name)}</span>`;
      li.addEventListener('click', () => {
        state.selectedPropId = prop.id;
        syncUI();
        draw();
      });
      list.appendChild(li);
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  function setStatus(msg) {
    const el = document.getElementById('status-text');
    if (el) el.textContent = msg;
  }

  function toast(msg) {
    setStatus(msg);
    const wrap = document.getElementById('toasts');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    wrap.appendChild(el);
    while (wrap.children.length > 3) wrap.firstChild.remove();
    setTimeout(() => el.remove(), 2400);
  }

  function openModal(opts = {}) {
    const modal = document.getElementById('modal');
    const input = document.getElementById('modal-input');
    const select = document.getElementById('modal-select');
    const ok = document.getElementById('modal-ok');
    const cancel = document.getElementById('modal-cancel');
    document.getElementById('modal-title').textContent = opts.title || '';
    document.getElementById('modal-body').textContent = opts.body || '';
    input.classList.toggle('hidden', !opts.input);
    input.value = opts.value || '';
    input.type = opts.inputType || 'text';
    if (opts.inputType === 'number') { input.min = '1'; input.max = '12'; input.step = '1'; }
    select.classList.toggle('hidden', !opts.options);
    select.innerHTML = '';
    (opts.options || []).forEach(o => {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      select.appendChild(opt);
    });
    if (opts.selectValue) select.value = opts.selectValue;
    ok.textContent = opts.okText || 'OK';
    ok.classList.toggle('btn-primary', !opts.danger);
    ok.classList.toggle('btn-danger', !!opts.danger);
    cancel.style.display = opts.hideCancel ? 'none' : '';
    modal.classList.remove('hidden');
    setTimeout(() => (opts.input ? input : ok).focus(), 20);
    return new Promise(resolve => { modalResolver = resolve; });
  }

  function closeModal(result) {
    const modal = document.getElementById('modal');
    if (modal) modal.classList.add('hidden');
    const resolve = modalResolver;
    modalResolver = null;
    if (resolve) resolve(result);
  }

  function submitModal() {
    const input = document.getElementById('modal-input');
    const select = document.getElementById('modal-select');
    closeModal({
      input: input.classList.contains('hidden') ? null : input.value,
      select: select.classList.contains('hidden') ? null : select.value,
    });
  }

  const HELP_TEXT = [
    'Space — play or pause',
    'Left / Right — previous or next frame',
    'Alt + arrows — nudge the figure or shape',
    'Shift while dragging — lock to a straight line',
    'N — new frame    T — in-between    H — hold',
    'C V F — copy, paste, or flip the pose',
    'E — open the Draw tool',
    'A — open or close the full-screen AI Agent Studio',
    'Escape — go Back from AI Agent, or exit Draw mode',
    'Delete — delete the selected shape',
    '[ ] — resize the shape',
    'Ctrl/Cmd+Z — undo    Ctrl/Cmd+Shift+Z — redo',
    'Ctrl/Cmd+S — save JSON',
    'M — maximize or minimize the stage for presenting',
    'Space — play or pause in presentation mode',
    '? — open this list',
  ].join('\n');

  function showHelp() {
    openModal({ title: 'Shortcuts', body: HELP_TEXT, okText: 'Close', hideCancel: true });
  }

  async function askTween() {
    const res = await openModal({
      title: 'Add in-betweens',
      body: 'New frames are inserted between this drawing and the next. Figures and shapes slide across.',
      input: true,
      inputType: 'number',
      value: '2',
      options: [
        { value: 'ease', label: 'Smooth' },
        { value: 'linear', label: 'Even steps' },
        { value: 'in', label: 'Starts slow' },
        { value: 'out', label: 'Ends slow' },
      ],
      selectValue: 'ease',
      okText: 'Create frames',
    });
    if (!res) return;
    tweenFrames(clamp(parseInt(res.input, 10) || 2, 1, 12), res.select || 'ease');
  }

  async function askHold() {
    const res = await openModal({
      title: 'Hold this frame',
      body: 'Repeats the current drawing so the pose stays on screen.',
      input: true,
      inputType: 'number',
      value: '2',
      okText: 'Hold',
    });
    if (!res) return;
    holdFrames(clamp(parseInt(res.input, 10) || 1, 1, 12));
  }

  async function askPreset() {
    const kind = document.getElementById('preset-kind').value;
    const labels = { walk: 'walk cycle', run: 'run cycle', wave: 'wave', jump: 'jump' };
    const res = await openModal({
      title: 'Replace frames with this move?',
      body: `The ${labels[kind] || 'preset'} replaces the timeline for the selected figure. Other figures keep their current pose. Undo restores the old frames.`,
      okText: 'Apply preset',
    });
    if (!res) return;
    applyPreset(kind);
  }

  async function renameSelectedProp() {
    const prop = selectedProp();
    if (!prop) { toast('Select a shape first'); return; }
    const res = await openModal({ title: 'Rename shape', input: true, value: prop.name, okText: 'Rename' });
    if (!res) return;
    const name = String(res.input || '').trim().slice(0, 40);
    if (!name) return;
    updatePropProperty('name', name);
    captureHistory('rename-prop');
    toast('Shape renamed');
  }

  async function editSelectedText() {
    const prop = selectedProp();
    if (!prop || prop.type !== 'text') { toast('Select a text shape first'); return; }
    const res = await openModal({ title: 'Edit text', input: true, value: prop.text || '', okText: 'Update' });
    if (!res) return;
    updatePropProperty('text', String(res.input || 'Text').slice(0, 40) || 'Text');
    captureHistory('text');
  }

  function renderThumb(canvasEl, frame) {
    const tctx = canvasEl.getContext('2d');
    const prev = ctx;
    ctx = tctx;
    try {
      ctx.setTransform(canvasEl.width / W, 0, 0, canvasEl.height / H, 0, 0);
      ctx.fillStyle = backgroundFill();
      ctx.fillRect(0, 0, W, H);
      if (bgImageEl && bgImageEl.complete && bgImageEl.naturalWidth) drawBgImage();
      if (state.showGround) {
        ctx.strokeStyle = state.darkMode ? '#94a3b8' : '#94a3b8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(40, GROUND_Y);
        ctx.lineTo(W - 40, GROUND_Y);
        ctx.stroke();
      }
      for (const p of (frame.props || [])) drawProp(p, { selected: false });
      for (const f of (frame.figures || [])) drawFigure(f, { showHandles: false });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    } finally {
      ctx = prev;
    }
  }

  function updateFrameChrome() {
    const cur = document.getElementById('current-frame-num');
    const total = document.getElementById('total-frame-num');
    const dur = document.getElementById('duration-label');
    if (cur) cur.textContent = state.currentFrame + 1;
    if (total) total.textContent = state.frames.length;
    if (dur) dur.textContent = formatDuration();
    const pf = document.getElementById('present-frame');
    if (pf) pf.textContent = `Frame ${state.currentFrame + 1} / ${state.frames.length}`;
    const thumbs = document.querySelectorAll('#timeline .frame-thumb');
    if (thumbs.length === state.frames.length) {
      thumbs.forEach((el, i) => el.classList.toggle('active', i === state.currentFrame));
      const active = document.querySelector('#timeline .frame-thumb.active');
      if (active) active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  function updateSnapButton() {
    const btn = document.getElementById('btn-snap');
    if (!btn) return;
    btn.classList.toggle('active-toggle', !!state.snap);
    btn.setAttribute('aria-pressed', state.snap ? 'true' : 'false');
    btn.textContent = state.snap ? 'Snap on' : 'Snap';
  }

  function updateAutosaveButton() {
    const btn = document.getElementById('btn-autosave-toggle');
    if (btn) btn.textContent = `Autosave: ${autosave ? 'On' : 'Off'}`;
    const chk = document.getElementById('settings-autosave');
    if (chk) chk.checked = !!autosave;
  }

  function setById(id, value) {
    const el = document.getElementById(id);
    if (el) el.value = value;
  }
  function checkById(id, value) {
    const el = document.getElementById(id);
    if (el) el.checked = !!value;
  }
  function textById(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  function syncSettingsUI() {
    setById('bg-brightness', state.bgBrightness);
    setById('settings-brightness', state.bgBrightness);
    textById('bg-brightness-value', state.bgBrightness);
    textById('settings-brightness-value', state.bgBrightness);
    setById('bg-color', state.bgColor);
    setById('settings-bg-color', state.bgColor);
    setById('fps', state.fps);
    setById('settings-fps', state.fps);
    textById('settings-fps-value', state.fps);
    checkById('settings-autosave', autosave);
    checkById('settings-auto-update', autoUpdate);
    document.getElementById('btn-tone-light')?.classList.toggle('active', !state.darkMode);
    document.getElementById('btn-tone-dark')?.classList.toggle('active', state.darkMode);
    checkById('settings-onion', state.onion);
    checkById('settings-grid', state.showGrid);
    checkById('settings-ground', state.showGround);
    checkById('settings-snap', state.snap);
  }

  function setBrightness(v) {
    state.bgBrightness = clamp(Math.round(Number(v) || 100), 50, 150);
    syncSettingsUI();
    draw();
    scheduleAutosave();
    saveSettings();
  }

  function setBgColor(v) {
    state.bgColor = v;
    syncSettingsUI();
    draw();
    scheduleAutosave();
  }

  function setFps(v) {
    state.fps = clamp(Math.round(Number(v) || 12), 1, 30);
    syncSettingsUI();
    textById('fps-value', state.fps);
    textById('fps-value-bottom', state.fps);
    if (state.playing) scheduleTick();
    scheduleAutosave();
  }

  function openSettings() {
    syncSettingsUI();
    document.getElementById('settings-overlay')?.classList.remove('hidden');
  }

  function closeSettings() {
    document.getElementById('settings-overlay')?.classList.add('hidden');
  }

  // --- Background image ---
  function loadBgImageFromData(dataUrl) {
    if (!dataUrl) { bgImageEl = null; return; }
    const img = new Image();
    img.onload = () => { bgImageEl = img; draw(); };
    img.onerror = () => { bgImageEl = null; draw(); };
    img.src = dataUrl;
  }

  function handleBgImageFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.bgImageData = String(reader.result);
      loadBgImageFromData(state.bgImageData);
      captureHistory('bg-image');
      setStatus('Background image loaded');
    };
    reader.readAsDataURL(file);
  }

  function clearBgImage() {
    state.bgImageData = null;
    bgImageEl = null;
    captureHistory('bg-image');
    draw();
    setStatus('Background image cleared');
  }

  // --- Dark mode / zoom ---
  function applyDarkMode() {
    document.body.classList.toggle('light-ui', !state.darkMode);
    document.getElementById('btn-tone-light')?.classList.toggle('active', !state.darkMode);
    document.getElementById('btn-tone-dark')?.classList.toggle('active', state.darkMode);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = state.darkMode ? '#111a2e' : '#e8edf7';
  }

  function setTone(dark) {
    state.darkMode = !!dark;
    const old = document.getElementById('dark-mode');
    if (old) old.checked = state.darkMode;
    applyDarkMode();
    syncSettingsUI();
    draw();
    saveSettings();
    setStatus(state.darkMode ? 'Dark tone' : 'Light tone');
  }

  // --- Install & Update (PWA) ---
  let deferredInstallPrompt = null;
  let swRegistration = null;
  let reloadingForUpdate = false;

  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }

  function refreshInstallButtons() {
    const show = !isStandalone();
    ['btn-install', 'btn-install-settings'].forEach(id => {
      const b = document.getElementById(id);
      if (b) b.classList.toggle('hidden', !show);
    });
  }

  function setUpdateStatus(msg, quiet) {
    textById('update-status', msg);
    if (msg && !quiet) setStatus(msg);
  }

  function skipWaitingAndReload(reg) {
    if (reloadingForUpdate) return;
    reloadingForUpdate = true;
    let done = false;
    const reloadOnce = () => {
      if (done) return;
      done = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', reloadOnce, { once: true });
    const worker = reg.waiting || reg.installing;
    if (worker) {
      try { worker.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {}
      setTimeout(reloadOnce, 2000);
    } else {
      reloadOnce();
    }
  }

  function withTimeout(promise, ms, fallback) {
    return Promise.race([
      Promise.resolve(promise),
      new Promise(resolve => setTimeout(() => resolve(fallback), ms)),
    ]);
  }

  function reloadFresh() {
    const base = location.href.split('?')[0].split('#')[0];
    window.location.href = base + '?v=' + Date.now();
  }

  async function updateApp(manual) {
    if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) {
      if (manual) {
        setUpdateStatus('Refreshing app...');
        reloadFresh();
      }
      return;
    }
    try {
      if (manual) setUpdateStatus('Checking for updates...');
      else textById('update-status', 'Checking for updates...');

      const reg = swRegistration || await withTimeout(navigator.serviceWorker.getRegistration(), 3000, null);
      if (!reg) {
        textById('update-status', manual ? 'App is up to date ✓' : '');
        setStatus(manual ? 'App is up to date ✓' : 'Ready');
        if (manual) reloadFresh();
        return;
      }
      await withTimeout(reg.update(), 4500, null);
      if (manual) {
        const cacheNames = await withTimeout(caches.keys(), 3000, []);
        await Promise.all((cacheNames || []).map(k => caches.delete(k)));
      }
      if (reg.waiting) {
        setUpdateStatus('New version found — updating...');
        skipWaitingAndReload(reg);
        return;
      }
      textById('update-status', manual ? 'App / website is up to date ✓' : '');
      setStatus(manual ? 'Updated to latest version ✓' : 'Ready');
      if (manual) {
        setTimeout(() => reloadFresh(), 250);
      }
    } catch (e) {
      textById('update-status', manual ? 'Update check failed — please reconnect' : '');
      setStatus(manual ? 'Update check failed — please reconnect' : 'Ready');
    }
  }

  function initPWA() {
    refreshInstallButtons();
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      refreshInstallButtons();
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      refreshInstallButtons();
      setUpdateStatus('FlipJoint installed ✓');
    });
    const installHandler = async () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        if (choice.outcome === 'accepted') setUpdateStatus('Installing FlipJoint...');
        refreshInstallButtons();
      } else if (isStandalone()) {
        setUpdateStatus('FlipJoint is already installed ✓');
      } else {
        setUpdateStatus('To install: Chrome menu ⋮ → Install app, or Share → Add to Home Screen');
      }
    };
    document.getElementById('btn-install')?.addEventListener('click', installHandler);
    document.getElementById('btn-install-settings')?.addEventListener('click', installHandler);
    document.getElementById('btn-update')?.addEventListener('click', () => updateApp(true));

    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').then(reg => {
        swRegistration = reg;
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller && autoUpdate) {
              setUpdateStatus('Updating FlipJoint...');
              skipWaitingAndReload(reg);
            }
          });
        });
      }).catch(() => {});
    }
  }
  function applyZoom() {
    const z = clamp(state.zoom, 0.5, 2);
    state.zoom = z;
    canvas.style.transform = `scale(${z})`;
    const label = document.getElementById('zoom-label');
    if (label) label.textContent = Math.round(z * 100) + '%';
  }

  // --- Save / Load / Export ---
  function saveProject() {
    commitFrame();
    const data = serializeProject();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    downloadBlob(blob, 'animation-project.json');
    setStatus('Project saved');
  }

  function loadProjectFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || !Array.isArray(data.frames) || data.frames.length === 0) {
          throw new Error('Invalid project file');
        }
        applyProjectData(data, { keepHistory: false });
        setStatus('Project loaded');
      } catch (err) {
        console.error(err);
        alert('Could not load project: ' + err.message);
      }
    };
    reader.readAsText(file);
  }

  async function exportPNGs() {
    commitFrame();
    if (state.frames.length === 0) return;
    const wasPlaying = state.playing;
    stopPlayback();
    const total = state.frames.length;
    const ok = confirm(`Export ${total} frame(s) as PNG images? Your browser may ask to allow multiple downloads.`);
    if (!ok) { if (wasPlaying) startPlayback(); return; }

    setStatus('Exporting PNG frames...');
    const originalFrame = state.currentFrame;
    const originalFigures = clone(state.figures);
    const originalProps = clone(state.props || []);
    const originalOnion = state.onion;

    for (let i = 0; i < state.frames.length; i++) {
      state.figures = clone(state.frames[i].figures);
      state.props = clone(state.frames[i].props || []);
      state.onion = false;
      clear();
      for (const p of (state.props || [])) drawProp(p, { selected: false });
      for (const f of state.figures) drawFigure(f, { showHandles: false });
      await new Promise((resolve) => {
        canvas.toBlob((blob) => {
          if (blob) downloadBlob(blob, `frame-${String(i + 1).padStart(3, '0')}.png`);
          resolve();
        }, 'image/png');
      });
      await sleep(220);
    }

    state.onion = originalOnion;
    state.currentFrame = originalFrame;
    state.figures = originalFigures;
    state.props = originalProps;
    syncUI();
    draw();
    setStatus(`Exported ${total} PNG frame(s)`);
  }

  async function exportVideo() {
    commitFrame();
    if (state.frames.length === 0) return;
    if (typeof MediaRecorder === 'undefined') {
      alert('Video export is not supported in this browser. Try Chrome or Edge, or use Export PNGs.');
      return;
    }
    const wasPlaying = state.playing;
    stopPlayback();

    const total = state.frames.length;
    setStatus('Recording video export...');
    const originalFrame = state.currentFrame;
    const originalFigures = clone(state.figures);
    const originalProps = clone(state.props || []);
    const originalOnion = state.onion;
    state.onion = false;

    const stream = canvas.captureStream(Math.max(1, state.fps));
    const chunks = [];
    const mimeCandidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
      'video/mp4'
    ];
    let mimeType = '';
    for (const m of mimeCandidates) {
      if (MediaRecorder.isTypeSupported(m)) { mimeType = m; break; }
    }

    let recorder;
    try {
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    } catch (e) {
      alert('Could not start video recorder: ' + e.message);
      state.onion = originalOnion;
      state.currentFrame = originalFrame;
      state.figures = originalFigures;
      state.props = originalProps;
      syncUI(); draw();
      return;
    }

    recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise((resolve) => { recorder.onstop = resolve; });
    recorder.start();

    // Render frames at configured FPS. We draw each frame and wait.
    const frameDelay = 1000 / clamp(state.fps, 1, 60);
    for (let pass = 0; pass < 1; pass++) {
      for (let i = 0; i < total; i++) {
        state.figures = clone(state.frames[i].figures);
        state.props = clone(state.frames[i].props || []);
        clear();
        for (const p of (state.props || [])) drawProp(p, { selected: false });
        for (const f of state.figures) drawFigure(f, { showHandles: false });
        await sleep(frameDelay);
      }
      if (total === 1) await sleep(800);
    }

    await sleep(Math.min(600, frameDelay * 2));
    recorder.stop();
    await done;

    const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'video/webm' });
    const ext = (blob.type.includes('mp4')) ? 'mp4' : 'webm';
    downloadBlob(blob, `animation.${ext}`);

    state.onion = originalOnion;
    state.currentFrame = originalFrame;
    state.figures = originalFigures;
    state.props = originalProps;
    syncUI();
    draw();
    setStatus(`Video exported (${ext.toUpperCase()})`);
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  // --- AI Agent (offline scenario + motion generator) ---
  const AGENT_BASE = {
    dx: 0, dy: 0, torso: 0, head: 0,
    uArmL: DOWN + 0.2, lArmL: DOWN + 0.3,
    uArmR: DOWN - 0.2, lArmR: DOWN - 0.3,
    uLegL: DOWN + 0.12, lLegL: DOWN + 0.08,
    uLegR: DOWN - 0.12, lLegR: DOWN - 0.05,
  };

  function smooth(t) { return t * t * (3 - 2 * t); }

  function interpSpec(a, b, t) {
    const out = {};
    for (const k of Object.keys(AGENT_BASE)) {
      out[k] = a[k] + (b[k] - a[k]) * t;
    }
    return out;
  }

  function poseFromSpec(hipX, hipY, s) {
    const place = (p, a, len) => ({ x: p.x + Math.cos(a) * len, y: p.y + Math.sin(a) * len });
    const j = { hip: { x: hipX, y: hipY } };
    const torsoA = -Math.PI / 2 + s.torso;
    j.neck = place(j.hip, torsoA, 55);
    j.head = place(j.neck, torsoA + s.head, 28);
    j.shoulderL = place(j.neck, Math.PI + s.torso, 28);
    j.shoulderR = place(j.neck, s.torso, 28);
    j.elbowL = place(j.shoulderL, s.uArmL, 38);
    j.handL = place(j.elbowL, s.lArmL, 34);
    j.elbowR = place(j.shoulderR, s.uArmR, 38);
    j.handR = place(j.elbowR, s.lArmR, 34);
    j.kneeL = place(j.hip, s.uLegL, 50);
    j.footL = place(j.kneeL, s.lLegL, 46);
    j.kneeR = place(j.hip, s.uLegR, 50);
    j.footR = place(j.kneeR, s.lLegR, 46);
    return j;
  }

  function cycleSpecs(count, fn) {
    const list = [];
    for (let i = 0; i < count; i++) list.push(fn((i / count) * Math.PI * 2, i));
    return list;
  }

  const AGENT_MOVES = {
    walk: {
      label: 'Walk cycle', cycle: true,
      keywords: ['walk', 'stroll', 'walking', 'march', 'step'],
      steps: 4,
      keys: () => cycleSpecs(8, (ph) => {
        const s = Math.sin(ph);
        const uL = DOWN - s * 0.48;
        const uR = DOWN + s * 0.48;
        return {
          dx: 0, dy: -Math.abs(Math.cos(ph)) * 4, torso: 0.06, head: -0.04,
          uArmL: DOWN + s * 0.45, lArmL: DOWN + s * 0.45 - 0.25,
          uArmR: DOWN - s * 0.45, lArmR: DOWN - s * 0.45 + 0.25,
          uLegL: uL, lLegL: uL + 0.12 + Math.max(0, s) * 0.7,
          uLegR: uR, lLegR: uR + 0.12 + Math.max(0, -s) * 0.7,
        };
      }),
    },
    run: {
      label: 'Run cycle', cycle: true,
      keywords: ['run', 'running', 'sprint', 'dash', 'jog', 'race'],
      steps: 4,
      keys: () => cycleSpecs(6, (ph) => {
        const s = Math.sin(ph);
        const uL = DOWN - s * 0.72;
        const uR = DOWN + s * 0.72;
        return {
          dx: 0, dy: -Math.abs(Math.cos(ph)) * 9 - 5, torso: 0.24, head: -0.18,
          uArmL: DOWN + s * 0.85 - 0.3, lArmL: DOWN + s * 0.85 - 1.2,
          uArmR: DOWN - s * 0.85 - 0.3, lArmR: DOWN - s * 0.85 - 0.9,
          uLegL: uL, lLegL: uL + 0.25 + Math.max(0, s) * 1.1,
          uLegR: uR, lLegR: uR + 0.25 + Math.max(0, -s) * 1.1,
        };
      }),
    },
    jump: {
      label: 'Jump',
      keywords: ['jump', 'leap', 'hop', 'bounce'],
      steps: 4,
      keys: [
        { dy: 0, uArmL: DOWN + 0.2, lArmL: DOWN + 0.3, uArmR: DOWN - 0.2, lArmR: DOWN - 0.3 },
        { dy: 24, torso: 0.26, head: -0.2, uArmL: DOWN + 1.0, lArmL: DOWN + 0.7, uArmR: DOWN - 0.6, lArmR: DOWN - 0.2, uLegL: DOWN - 0.5, lLegL: DOWN + 0.45, uLegR: DOWN - 0.2, lLegR: DOWN + 0.65 },
        { dy: -42, torso: 0.12, uArmL: -2.3, lArmL: -1.95, uArmR: -0.85, lArmR: -1.3, uLegL: DOWN - 0.32, lLegL: DOWN + 0.12, uLegR: DOWN + 0.2, lLegR: DOWN + 0.5 },
        { dy: -112, torso: 0.06, uArmL: -2.2, lArmL: -1.8, uArmR: -0.95, lArmR: -1.35, uLegL: 1.05, lLegL: 2.2, uLegR: 1.65, lLegR: 2.5, hold: 1 },
        { dy: -64, torso: 0.1, uArmL: -2.1, lArmL: -1.7, uArmR: -1.0, lArmR: -1.4, uLegL: DOWN - 0.38, lLegL: DOWN + 0.3, uLegR: DOWN + 0.3, lLegR: DOWN + 0.45 },
        { dy: 22, torso: 0.28, uArmL: DOWN + 0.6, lArmL: DOWN + 0.3, uArmR: DOWN - 0.6, lArmR: DOWN - 0.3, uLegL: DOWN - 0.5, lLegL: DOWN + 0.45, uLegR: DOWN - 0.2, lLegR: DOWN + 0.65 },
        { dy: 0, uArmL: DOWN + 0.2, lArmL: DOWN + 0.3, uArmR: DOWN - 0.2, lArmR: DOWN - 0.3 },
      ],
    },
    wave: {
      label: 'Wave hello', cycle: true,
      keywords: ['wave', 'hello', 'hi', 'greet'],
      steps: 4,
      keys: () => cycleSpecs(6, (ph) => {
        const w = Math.sin(ph);
        return {
          dy: 0, head: w * 0.08,
          uArmL: DOWN + 0.2, lArmL: DOWN + 0.32,
          uArmR: -0.95, lArmR: -1.57 + w * 0.6,
          uLegL: DOWN + 0.12, lLegL: DOWN + 0.08,
          uLegR: DOWN - 0.12, lLegR: DOWN - 0.05,
        };
      }),
    },
    punch: {
      label: 'Punch combo',
      keywords: ['punch', 'jab', 'box', 'boxing', 'hit'],
      steps: 4,
      keys: [
        { dx: 0, torso: 0.12, uArmL: 0.7, lArmL: -0.3, uArmR: 0.6, lArmR: -0.4, uLegL: DOWN - 0.25, lLegL: DOWN + 0.15, uLegR: DOWN + 0.25, lLegR: DOWN + 0.1 },
        { dx: 8, torso: 0.2, uArmL: -0.15, lArmL: 0.0, uArmR: 0.9, lArmR: -0.3, uLegL: DOWN - 0.3, lLegL: DOWN + 0.12, uLegR: DOWN + 0.3, lLegR: DOWN + 0.1 },
        { dx: 18, torso: 0.25, uArmL: 0.4, lArmL: -0.2, uArmR: 1.0, lArmR: -0.2, uLegL: DOWN - 0.32, lLegL: DOWN + 0.15, uLegR: DOWN + 0.32, lLegR: DOWN + 0.1 },
        { dx: 12, torso: 0.3, uArmL: 0.4, lArmL: -0.2, uArmR: 1.0, lArmR: -0.2, uLegL: DOWN - 0.3, lLegL: DOWN + 0.12, uLegR: DOWN + 0.3, lLegR: DOWN + 0.1 },
        { dx: 26, torso: -0.1, uArmL: 0.3, lArmL: -0.4, uArmR: -0.1, lArmR: 0.0, uLegL: DOWN - 0.35, lLegL: DOWN + 0.12, uLegR: DOWN + 0.35, lLegR: DOWN + 0.12 },
        { dx: 0, torso: 0.12, uArmL: 0.7, lArmL: -0.3, uArmR: 0.6, lArmR: -0.4, uLegL: DOWN - 0.25, lLegL: DOWN + 0.15, uLegR: DOWN + 0.25, lLegR: DOWN + 0.1 },
      ],
    },
    kick: {
      label: 'High kick',
      keywords: ['kick', 'kicking', 'karate', 'martial'],
      steps: 4,
      keys: [
        { dx: 0, dy: 0, torso: 0.1, uArmL: 0.7, lArmL: -0.2, uArmR: 0.5, lArmR: -0.4, uLegL: DOWN - 0.15, lLegL: DOWN, uLegR: DOWN + 0.2, lLegR: DOWN },
        { dx: -10, dy: 4, torso: -0.15, uArmL: 0.4, lArmL: -0.5, uArmR: 0.2, lArmR: -0.6, uLegL: DOWN - 0.1, lLegL: DOWN, uLegR: 0.55, lLegR: 1.75 },
        { dx: -14, dy: -4, torso: -0.32, uArmL: -0.6, lArmL: -1.4, uArmR: 1.2, lArmR: 1.5, uLegL: DOWN - 0.12, lLegL: DOWN, uLegR: 0.08, lLegR: 0.02 },
        { dx: -14, dy: -4, torso: -0.32, uArmL: -0.6, lArmL: -1.4, uArmR: 1.2, lArmR: 1.5, uLegL: DOWN - 0.12, lLegL: DOWN, uLegR: 0.08, lLegR: 0.02, hold: 1 },
        { dx: -6, dy: 2, torso: -0.05, uArmL: 0.5, lArmL: 0.1, uArmR: 0.5, lArmR: -0.3, uLegL: DOWN - 0.12, lLegL: DOWN, uLegR: 0.6, lLegR: 1.8 },
        { dx: 0, dy: 0, torso: 0.1, uArmL: 0.7, lArmL: -0.2, uArmR: 0.5, lArmR: -0.4, uLegL: DOWN - 0.15, lLegL: DOWN, uLegR: DOWN + 0.2, lLegR: DOWN },
      ],
    },
    fight: {
      label: 'Fight sequence',
      keywords: ['fight', 'fighting', 'combat', 'brawl', 'battle'],
      steps: 3,
      keys: [
        { dx: -8, torso: 0.14, uArmL: 0.6, lArmL: -0.3, uArmR: 0.5, lArmR: -0.5, uLegL: DOWN - 0.25, lLegL: DOWN + 0.15, uLegR: DOWN + 0.25, lLegR: DOWN + 0.1 },
        { dx: 18, torso: 0.24, uArmL: 0.0, lArmL: 0.0, uArmR: 0.8, lArmR: -0.4, uLegL: DOWN - 0.32, lLegL: DOWN + 0.12, uLegR: DOWN + 0.32, lLegR: DOWN + 0.1 },
        { dx: 22, torso: 0.1, uArmL: 0.4, lArmL: -0.3, uArmR: 0.0, lArmR: 0.0, uLegL: DOWN - 0.3, lLegL: DOWN + 0.15, uLegR: DOWN + 0.3, lLegR: DOWN + 0.1 },
        { dx: 8, dy: 4, torso: -0.2, uArmL: -0.5, lArmL: -1.3, uArmR: 1.1, lArmR: 1.4, uLegL: DOWN - 0.12, lLegL: DOWN, uLegR: 0.1, lLegR: 0.05 },
        { dx: 14, dy: 0, torso: 0.18, uArmL: -0.7, lArmL: -1.1, uArmR: 0.7, lArmR: -0.3, uLegL: DOWN - 0.3, lLegL: DOWN + 0.15, uLegR: DOWN + 0.25, lLegR: DOWN + 0.1 },
        { dx: -10, torso: 0.14, uArmL: 0.6, lArmL: -0.3, uArmR: 0.5, lArmR: -0.5, uLegL: DOWN - 0.25, lLegL: DOWN + 0.15, uLegR: DOWN + 0.25, lLegR: DOWN + 0.1 },
      ],
    },
    dance: {
      label: 'Dance groove', cycle: true,
      keywords: ['dance', 'dancing', 'groove', 'party', 'disco'],
      steps: 4,
      keys: () => cycleSpecs(8, (ph) => {
        const s = Math.sin(ph), c = Math.cos(ph);
        const armUp = c > 0;
        return {
          dx: s * 18, dy: -Math.abs(s) * 12, torso: s * 0.24, head: -s * 0.15,
          uArmL: armUp ? -2.4 + s * 0.4 : DOWN + 0.7 + s * 0.4,
          lArmL: armUp ? -1.6 + s * 0.5 : 0.2 + s * 0.4,
          uArmR: armUp ? -0.7 + s * 0.4 : DOWN - 0.7 + s * 0.4,
          lArmR: armUp ? -1.5 + s * 0.5 : Math.PI - 0.2 + s * 0.4,
          uLegL: DOWN - 0.2 - s * 0.2, lLegL: DOWN + 0.35,
          uLegR: DOWN + 0.2 + s * 0.2, lLegR: DOWN - 0.35 + 0.6,
        };
      }),
    },
    celebrate: {
      label: 'Celebrate',
      keywords: ['celebrate', 'cheer', 'win', 'victory', 'yay', 'triumph', 'hooray'],
      steps: 4,
      keys: [
        { dx: 0, dy: 0, uArmL: -2.4, lArmL: -1.6, uArmR: -0.75, lArmR: -1.5 },
        { dx: -8, dy: -32, torso: -0.1, uArmL: -2.5, lArmL: -1.7, uArmR: -0.6, lArmR: -1.4, uLegL: DOWN - 0.4, lLegL: DOWN + 0.2, uLegR: DOWN + 0.2, lLegR: DOWN + 0.4 },
        { dx: 0, dy: 8, torso: 0.1, uArmL: -1.9, lArmL: -1.4, uArmR: -1.2, lArmR: -1.7, uLegL: DOWN - 0.35, lLegL: DOWN + 0.3, uLegR: DOWN + 0.35, lLegR: DOWN + 0.3 },
        { dx: 8, dy: -32, torso: 0.1, uArmL: -2.5, lArmL: -1.7, uArmR: -0.6, lArmR: -1.4, uLegL: DOWN - 0.4, lLegL: DOWN + 0.2, uLegR: DOWN + 0.2, lLegR: DOWN + 0.4 },
        { dx: 0, dy: 4, uArmL: -2.4, lArmL: -1.6, uArmR: -0.75, lArmR: -1.5, hold: 3 },
      ],
    },
    clap: {
      label: 'Clap', cycle: true,
      keywords: ['clap', 'applaud', 'applause'],
      steps: 3,
      keys: () => cycleSpecs(6, (ph) => {
        const open = (Math.cos(ph) + 1) / 2; // 1 open, 0 closed
        return {
          dy: 0,
          uArmL: 0.02 + open * 0.25, lArmL: 0.95 + open * 0.55,
          uArmR: Math.PI - 0.02 - open * 0.25, lArmR: 2.2 - open * 0.55,
          uLegL: DOWN + 0.1, lLegL: DOWN + 0.08,
          uLegR: DOWN - 0.1, lLegR: DOWN - 0.05,
        };
      }),
    },
    sit: {
      label: 'Sit down',
      keywords: ['sit', 'sitting', 'sit down', 'rest'],
      steps: 4,
      keys: [
        { dy: 0, uArmL: DOWN + 0.2, lArmL: DOWN + 0.3, uArmR: DOWN - 0.2, lArmR: DOWN - 0.3 },
        { dy: 18, torso: 0.18, uLegL: 1.0, lLegL: 1.6, uLegR: 1.3, lLegR: 1.7, uArmL: 1.2, lArmL: 0.3, uArmR: 1.3, lArmR: 0.3 },
        { dy: 50, torso: -0.04, head: 0.05, uLegL: 0.12, lLegL: 1.5, uLegR: 0.24, lLegR: 1.55, uArmL: 1.15, lArmL: 0.25, uArmR: 1.3, lArmR: 0.3 },
        { dy: 50, torso: -0.02, head: 0.02, uLegL: 0.12, lLegL: 1.5, uLegR: 0.24, lLegR: 1.55, uArmL: 1.15, lArmL: 0.25, uArmR: 1.3, lArmR: 0.3, hold: 6 },
      ],
    },
    bow: {
      label: 'Bow',
      keywords: ['bow', 'respect', 'thank'],
      steps: 4,
      keys: [
        { dy: 0, torso: 0, head: 0 },
        { dy: 6, torso: 0.95, head: 0.35, uArmL: DOWN + 0.1, lArmL: DOWN + 0.05, uArmR: DOWN - 0.1, lArmR: DOWN - 0.05, uLegL: DOWN + 0.08, lLegL: DOWN + 0.05, uLegR: DOWN - 0.08, lLegR: DOWN - 0.05, hold: 4 },
        { dy: 6, torso: 0.95, head: 0.35, uArmL: DOWN + 0.1, lArmL: DOWN + 0.05, uArmR: DOWN - 0.1, lArmR: DOWN - 0.05, uLegL: DOWN + 0.08, lLegL: DOWN + 0.05, uLegR: DOWN - 0.08, lLegR: DOWN - 0.05 },
        { dy: 0, torso: 0, head: 0 },
      ],
    },
    fall: {
      label: 'Fall down',
      keywords: ['fall', 'faint', 'collapse', 'knocked', 'fall down', 'pass out'],
      steps: 4,
      keys: [
        { dx: 0, dy: 0, torso: 0 },
        { dx: -22, dy: 4, torso: -0.28, head: -0.2, uArmL: -0.4, lArmL: -1.0, uArmR: -2.6, lArmR: -2.2, uLegL: DOWN - 0.3, lLegL: DOWN, uLegR: DOWN + 0.3, lLegR: DOWN },
        { dx: -60, dy: 40, torso: -1.15, head: -0.2, uArmL: -0.8, lArmL: -0.5, uArmR: -2.4, lArmR: -2.0, uLegL: 1.1, lLegL: 1.2, uLegR: 1.6, lLegR: 1.6 },
        { dx: -92, dy: 78, torso: -1.45, head: 0, uArmL: 0.4, lArmL: 0.2, uArmR: -0.3, lArmR: -0.1, uLegL: 0.05, lLegL: 0.1, uLegR: 0.2, lLegR: 0.18, hold: 5 },
      ],
    },
    point: {
      label: 'Point',
      keywords: ['point', 'pointing', 'look', 'there'],
      steps: 4,
      keys: [
        { dy: 0, uArmR: DOWN - 0.2, lArmR: DOWN - 0.3 },
        { dy: 0, head: -0.12, uArmL: DOWN + 0.25, lArmL: DOWN + 0.5, uArmR: -0.08, lArmR: -0.08, uLegL: DOWN + 0.18, lLegL: DOWN + 0.06, uLegR: DOWN - 0.16, lLegR: DOWN - 0.04, hold: 8 },
        { dy: 0, uArmR: DOWN - 0.2, lArmR: DOWN - 0.3 },
      ],
    },
    stretch: {
      label: 'Stretch', cycle: true,
      keywords: ['stretch', 'warm up', 'exercise', 'workout'],
      steps: 4,
      keys: () => cycleSpecs(6, (ph) => {
        const s = Math.sin(ph);
        return {
          dy: -4, torso: s * 0.22, head: -s * 0.1,
          uArmL: -2.35 + s * 0.15, lArmL: -1.85,
          uArmR: -0.8 + s * 0.15, lArmR: -1.3,
          uLegL: DOWN + 0.2, lLegL: DOWN + 0.05,
          uLegR: DOWN - 0.2, lLegR: DOWN - 0.05,
        };
      }),
    },
  };

  // Extra helper keyframes used by scenarios
  const EXTRA_KEYS = {
    idle: [{ dy: 0, uArmL: DOWN + 0.2, lArmL: DOWN + 0.3, uArmR: DOWN - 0.2, lArmR: DOWN - 0.3, hold: 5 }],
    lookDown: [{ dy: 4, torso: 0.22, head: 0.42, uArmL: DOWN + 0.22, lArmL: DOWN + 0.3, uArmR: DOWN - 0.22, lArmR: DOWN - 0.3, uLegL: DOWN + 0.14, lLegL: DOWN + 0.06, uLegR: DOWN - 0.14, lLegR: DOWN - 0.04, hold: 8 }],
    crouchBack: [{ dy: 26, dx: -8, torso: 0.28, head: -0.15, uArmL: DOWN + 1.1, lArmL: DOWN + 0.8, uArmR: DOWN - 0.7, lArmR: DOWN - 0.3, uLegL: DOWN - 0.5, lLegL: DOWN + 0.45, uLegR: DOWN - 0.2, lLegR: DOWN + 0.65, hold: 3 }],
    guard: [{ dx: -4, dy: 6, torso: 0.16, uArmL: 0.75, lArmL: -0.35, uArmR: 0.65, lArmR: -0.45, uLegL: DOWN - 0.28, lLegL: DOWN + 0.15, uLegR: DOWN + 0.28, lLegR: DOWN + 0.1, hold: 4 }],
    flinch: [
      { dx: -8, torso: -0.2, head: -0.2, uArmL: -0.3, lArmL: -0.9, uArmR: -2.5, lArmR: -2.0, uLegL: DOWN - 0.3, lLegL: DOWN + 0.2, uLegR: DOWN + 0.3, lLegR: DOWN + 0.2 },
      { dx: -34, dy: 10, torso: -0.4, head: -0.25, uArmL: 0.2, lArmL: -0.4, uArmR: -2.8, lArmR: -2.4, uLegL: DOWN - 0.4, lLegL: DOWN + 0.3, uLegR: DOWN + 0.35, lLegR: DOWN + 0.25 },
      { dx: -26, dy: 6, torso: -0.2, head: -0.1, uArmL: 0.7, lArmL: -0.3, uArmR: 0.6, lArmR: -0.4, uLegL: DOWN - 0.25, lLegL: DOWN + 0.15, uLegR: DOWN + 0.25, lLegR: DOWN + 0.1 },
      { dx: -20, dy: 6, torso: 0.14, uArmL: 0.7, lArmL: -0.3, uArmR: 0.6, lArmR: -0.4, uLegL: DOWN - 0.25, lLegL: DOWN + 0.15, uLegR: DOWN + 0.25, lLegR: DOWN + 0.1, hold: 4 },
    ],
    launchArc: [
      { dy: 6, torso: 0.2, uArmL: DOWN + 0.8, lArmL: DOWN + 0.5, uArmR: DOWN - 0.4, lArmR: DOWN - 0.2, uLegL: DOWN - 0.45, lLegL: DOWN + 0.4, uLegR: DOWN - 0.15, lLegR: DOWN + 0.55 },
      { dy: -55, torso: 0.14, uArmL: -2.2, lArmL: -1.85, uArmR: -0.9, lArmR: -1.3, uLegL: DOWN - 0.3, lLegL: DOWN + 0.2, uLegR: DOWN + 0.15, lLegL: DOWN + 0.4, lLegR: DOWN + 0.4 },
      { dy: -122, torso: 0.05, uArmL: -2.1, lArmL: -1.75, uArmR: -1.0, lArmR: -1.4, uLegL: 1.1, lLegL: 2.2, uLegR: 1.6, lLegR: 2.4, hold: 1 },
      { dy: -95, torso: 0.08, uArmL: -2.2, lArmL: -1.85, uArmR: -0.9, lArmR: -1.3, uLegL: DOWN - 0.35, lLegL: DOWN + 0.25, uLegR: DOWN + 0.3, lLegR: DOWN + 0.35 },
      { dy: -25, torso: 0.16, uArmL: -2.0, lArmL: -1.6, uArmR: -1.1, lArmR: -1.5, uLegL: DOWN - 0.4, lLegL: DOWN + 0.35, uLegR: DOWN - 0.2, lLegR: DOWN + 0.4 },
    ],
    landRoll: [
      { dy: 24, torso: 0.32, head: -0.2, uArmL: DOWN + 0.5, lArmL: DOWN + 0.1, uArmR: DOWN - 0.5, lArmR: DOWN - 0.1, uLegL: DOWN - 0.5, lLegL: DOWN + 0.45, uLegR: DOWN - 0.2, lLegR: DOWN + 0.65 },
      { dy: 10, torso: 0.18, uArmL: DOWN + 0.3, lArmL: DOWN + 0.3, uArmR: DOWN - 0.3, lArmR: DOWN - 0.3, uLegL: DOWN - 0.2, lLegL: DOWN + 0.1, uLegR: DOWN + 0.2, lLegR: DOWN + 0.1 },
      { dy: 0, torso: 0, uArmL: DOWN + 0.2, lArmL: DOWN + 0.3, uArmR: DOWN - 0.2, lArmR: DOWN - 0.3 },
    ],
  };

  function moveKeys(move) {
    if (Array.isArray(move)) return move;
    if (EXTRA_KEYS[move]) return EXTRA_KEYS[move];
    const def = AGENT_MOVES[move];
    if (!def) return EXTRA_KEYS.idle;
    return typeof def.keys === 'function' ? def.keys() : def.keys;
  }

  function sampleMove(move, stepsOverride, loopOverride) {
    const keys = moveKeys(move).map(k => Object.assign({}, AGENT_BASE, k));
    if (!keys.length) return [];
    const def = AGENT_MOVES[move];
    const steps = clamp(stepsOverride || (def && def.steps) || 4, 1, 20);
    const list = keys.slice();
    // Close loop seamlessly for cycle moves unless explicitly disabled
    const isCycle = loopOverride != null ? loopOverride : !!(def && def.cycle);
    if (isCycle) list.push(keys[0]);
    const out = [];
    for (let i = 0; i < list.length - 1; i++) {
      const a = list[i], b = list[i + 1];
      const extraHold = a.hold || 0;
      for (let h = 0; h < extraHold; h++) out.push(Object.assign({}, a));
      for (let s = 0; s < steps; s++) {
        out.push(interpSpec(a, b, smooth(s / steps)));
      }
    }
    out.push(Object.assign({}, list[list.length - 1]));
    return out;
  }

  function runSegments(segments, opts = {}) {
    const out = [];
    let travelAcc = opts.startTravel || 0;
    for (const seg of segments) {
      const samples = sampleMove(seg.move, seg.steps, seg.loop);
      const n = Math.max(1, samples.length - 1);
      samples.forEach((s, i) => {
        const t = i / n;
        out.push(Object.assign({}, s, {
          dx: travelAcc + (seg.travel || 0) * t + (s.dx || 0),
          dy: (s.dy || 0) + (seg.dyOffset || 0),
          label: seg.label || '',
        }));
      });
      travelAcc += (seg.travel || 0);
    }
    return out;
  }

  function buildTrackJoints(samples, baseX, baseY) {
    return samples.map(s => {
      const x = clamp(baseX + (s.dx || 0), 92, W - 92);
      const y = clamp(baseY + (s.dy || 0), 90, GROUND_Y - 12);
      const joints = poseFromSpec(x, y, s);
      // Keep feet from dipping below the ground line on grounded poses
      const maxFootY = Math.max(joints.footL.y, joints.footR.y, joints.handL.y - 6, joints.handR.y - 6);
      const allowBelow = (s.dy || 0) < -45; // mid-jump poses can be higher only
      if (!allowBelow && maxFootY > GROUND_Y) {
        const shift = maxFootY - GROUND_Y;
        for (const n of Object.keys(joints)) joints[n].y -= shift;
      }
      return joints;
    });
  }

  function makePlatform(cx, w, h, color, topY) {
    const top = topY != null ? topY : GROUND_Y;
    const p = makeProp('rect', cx, top + h / 2);
    p.w = w; p.h = h;
    p.fill = color || '#475569';
    p.stroke = '#1e293b';
    p.name = 'Platform';
    return p;
  }

  function makeCaptionProp(text) {
    const p = makeProp('text', W / 2, 42);
    p.text = text || '';
    p.name = 'Beat Caption';
    p.fill = state.darkMode ? '#f8fafc' : '#111827';
    p.stroke = 'transparent';
    p.strokeWidth = 0;
    p.w = 520;
    p.h = 36;
    return p;
  }

  const AGENT_SCENARIOS = [
    {
      id: 'cliff',
      title: 'The Canyon Leap',
      tags: ['cliff', 'canyon', 'gap', 'ledge', 'chasm', 'gorge'],
      summary: 'A stick hero reaches the edge of a canyon, hesitates, sizes up the gap, backs up, sprints, and leaps across — landing clean and celebrating.',
      setup: () => [
        makePlatform(150, 300, 120, '#64748b'),
        makePlatform(810, 300, 120, '#64748b'),
      ],
      build: () => {
        const hero = runSegments([
          { move: 'walk', travel: 80, label: '1. Approaching the canyon edge' },
          { move: 'lookDown', label: '2. Peeking into the canyon...' },
          { move: 'crouchBack', travel: -105, label: '3. Stepping back for a run-up' },
          { move: 'run', travel: 105, loop: false, label: '4. Sprinting toward the edge!' },
          { move: 'launchArc', travel: 445, label: '5. Big leap across the canyon!' },
          { move: 'landRoll', label: '6. Sticking the landing' },
          { move: 'celebrate', loop: false, label: '7. Made it!' },
        ], { startTravel: 90 });
        return { tracks: [hero], baseXs: [110], captions: true };
      },
    },
    {
      id: 'chase',
      title: 'Rooftop Chase',
      tags: ['chase', 'pursuit', 'escape', 'run away', 'runaway', 'running away'],
      summary: 'One figure bolts across the stage with a chaser hot on their heels. The runner breaks into a sprint and vaults ahead while the pursuer closes the distance.',
      summaryExtra: 'Tip: recolor the two figures with the Figure color picker to tell them apart.',
      setup: () => [],
      build: () => {
        const runner = runSegments([
          { move: 'lookDown', label: '1. Runner spots danger' },
          { move: 'run', travel: 430, loop: false, steps: 4, label: '2. RUN!' },
          { move: 'jump', travel: 150, label: '3. Vaulting an obstacle' },
          { move: 'run', travel: 260, loop: false, label: '4. Sprinting to escape' },
          { move: 'celebrate', loop: false, label: '5. Got away!' },
        ], { startTravel: 0 });
        const chaser = runSegments([
          { move: 'point', label: '1. Pursuer spots them' },
          { move: 'run', travel: 390, loop: false, steps: 4, label: '2. Chasing!' },
          { move: 'jump', travel: 120, label: '3. Leaping after them' },
          { move: 'run', travel: 240, loop: false, label: '4. Still on their tail' },
          { move: 'flinch', label: '5. Too late...' },
        ], { startTravel: 0 });
        return { tracks: [runner, chaser], baseXs: [110, 45], captions: true };
      },
    },
    {
      id: 'duel',
      title: 'Dojo Duel',
      tags: ['duel', 'fight', 'fight scene', 'battle', 'combat', 'martial arts', 'karate fight', 'kung fu', 'two figures fight'],
      summary: 'Two stick fighters square up. Fighter 1 opens with jabs, Fighter 2 counter-attacks, and a flying kick settles the round.',
      setup: () => [],
      build: () => {
        const f1 = runSegments([
          { move: 'guard', label: '1. Round 1 — face off' },
          { move: 'punch', travel: 70, label: '2. Fighter 1 strikes first!' },
          { move: 'kick', travel: 30, label: '3. High kick follow-up' },
          { move: 'bow', label: '4. Respect to the rival' },
        ]);
        const f2 = runSegments([
          { move: 'guard', label: '1. Round 1 — face off' },
          { move: 'flinch', travel: -30, label: '2. Fighter 2 takes the hit!' },
          { move: 'flinch', travel: -65, label: '3. Knocked back by the kick' },
          { move: 'bow', travel: 0, label: '4. Respect to the rival' },
        ]);
        return { tracks: [f1, f2], baseXs: [310, 590], captions: true };
      },
    },
    {
      id: 'soccer',
      title: 'Last-Second Goal',
      tags: ['soccer', 'football', 'penalty', 'goal', 'kick the ball', 'ball', 'sports'],
      summary: 'Our striker sizes up the ball, points at the top corner, takes a short run-up, and smashes it into the goal on the exact frame of the kick.',
      setup: () => {
        const ball = makeProp('ball', 405, GROUND_Y - 20);
        ball.w = ball.h = 40;
        ball.name = 'Soccer Ball';
        ball.fill = '#f8fafc';
        const post = makeProp('rect', 895, GROUND_Y - 85);
        post.w = 14; post.h = 170; post.fill = '#f59e0b'; post.stroke = '#92400e'; post.name = 'Goal Post';
        const bar = makeProp('rect', 840, GROUND_Y - 170);
        bar.w = 110; bar.h = 12; bar.fill = '#f59e0b'; bar.stroke = '#92400e'; bar.name = 'Goal Crossbar';
        return [ball, post, bar];
      },
      moveProps: (props, i) => {
        const ball = props[0];
        const kickIdx = this._kickIdx || 40;
        const flightEnd = kickIdx + 22;
        if (i <= kickIdx) {
          ball.x = 405; ball.y = GROUND_Y - 20; ball.rotation = 0;
        } else {
          const t = Math.min(1, (i - kickIdx) / Math.max(1, flightEnd - kickIdx));
          const ease = 1 - Math.pow(1 - t, 2);
          ball.x = 405 + ease * 475;
          ball.y = (GROUND_Y - 20) - Math.sin(Math.min(1, t * 1.15) * Math.PI) * 115;
          ball.rotation = (ball.rotation || 0) + 22;
        }
        return props;
      },
      build: () => {
        const seg = (move, travel, label, extra) => Object.assign({ move, travel, label }, extra || {});
        const hero = runSegments([
          seg('walk', 70, '1. Sizing up the penalty spot', { loop: false }),
          seg('point', 0, '2. Picking the top corner'),
          seg('crouchBack', -45, '3. Taking the run-up'),
          seg('run', 55, '4. Charging the ball', { loop: false, steps: 3 }),
          seg('kick', 10, '5. STRIKE! Goal!'),
          seg('celebrate', 40, '6. GOAL CELEBRATION!', { loop: false }),
        ], { startTravel: 0 });
        const kickStartIdx = hero.findIndex(sm => sm.label === '5. STRIKE! Goal!');
        this._kickIdx = (kickStartIdx >= 0 ? kickStartIdx : 40) + Math.floor(22 * 0.32);
        return { tracks: [hero], baseXs: [285], captions: true };
      },
    },
    {
      id: 'rescue',
      title: 'Rescue on the Ledge',
      tags: ['rescue', 'save', 'hero', 'saves', 'superhero'],
      summary: 'A friend is stranded high on a cliff ledge, waving for help. The hero rushes to the base, checks the climb, and waves reassurance while calling for a rescue.',
      setup: () => [makePlatform(770, 220, 150, '#64748b', GROUND_Y - 150)],
      build: () => {
        const hero = runSegments([
          { move: 'walk', travel: 110, label: '1. Hero hears a cry for help' },
          { move: 'point', label: '2. Spots the stranded friend up high' },
          { move: 'run', travel: 340, loop: false, label: '3. Racing to the base of the cliff' },
          { move: 'lookDown', label: '4. Looking up, planning the climb' },
          { move: 'jump', label: '5. Testing a leap toward the ledge' },
          { move: 'wave', loop: false, label: '6. "Hang on! Help is coming!"' },
        ], { startTravel: 60 });
        const friend = runSegments([
          { move: 'wave', label: '1. Waving for help!' },
          { move: 'point', label: '2. Pointing down at the hero' },
          { move: 'lookDown', label: '3. Watching the hero arrive' },
          { move: 'clap', loop: false, label: '4. Hope returns!' },
          { move: 'wave', label: '5. Waving back: thank you!' },
        ]);
        return { tracks: [hero, friend], baseXs: [100, 760], baseYs: [GROUND_Y - 96, GROUND_Y - 246], captions: true };
      },
    },
    {
      id: 'party',
      title: 'Dance Party Finale',
      tags: ['party', 'dance party', 'birthday', 'celebration', 'concert', 'festival'],
      summary: 'Two characters start grooving in place, throw in a jump and a clap, and finish with a big victory pose.',
      setup: () => [],
      build: () => {
        const mk = () => runSegments([
          { move: 'walk', travel: 20, loop: false, steps: 2, label: '1. Warming up on the floor' },
          { move: 'dance', loop: false, label: '2. Groove time!' },
          { move: 'clap', loop: false, label: '3. Clap along!' },
          { move: 'jump', label: '4. Jump in the air' },
          { move: 'celebrate', loop: false, label: '5. Finale pose!' },
        ]);
        return { tracks: [mk(), mk()], baseXs: [290, 630], captions: true };
      },
    },
    {
      id: 'sneak',
      title: 'Midnight Heist',
      tags: ['sneak', 'sneaking', 'spy', 'stealth', 'heist', 'thief', 'sneaky'],
      summary: 'A sneaky stick figure tiptoes in, freezes and looks around, tiptoes past, and makes a quiet dash for it.',
      summaryExtra: 'Draw tip: open Draw → Square to sketch a laser beam or treasure chest for them to sneak past!',
      build: () => {
        const walkKeys = AGENT_MOVES.walk.keys().map((k, i) => Object.assign({}, k, { torso: 0.35, head: 0.2, dy: 10, hold: i % 2 === 0 ? 2 : 0 }));
        const hero = runSegments([
          { move: walkKeys, travel: 180, label: '1. Tiptoeing in...' },
          { move: 'lookDown', label: '2. Freeze! Is anyone watching?' },
          { move: walkKeys, travel: 220, label: '3. Sneaking past the loot' },
          { move: 'run', travel: 230, loop: false, label: '4. Grab and dash!' },
          { move: 'celebrate', loop: false, label: '5. Clean getaway' },
        ], { startTravel: 40 });
        return { tracks: [hero], baseXs: [100], captions: true };
      },
      props: () => {
        const chest = makeProp('rect', 620, GROUND_Y - 32);
        chest.w = 64; chest.h = 48; chest.fill = '#f59e0b'; chest.name = 'Treasure Chest';
        return [chest];
      },
    },
    {
      id: 'training',
      title: 'Morning Training Montage',
      tags: ['training', 'workout', 'exercise', 'warmup', 'warm up', 'gym', 'montage', 'fitness'],
      summary: 'Warm-up stretches flow into jumping jacks-style jumps, high kicks, a sprint, and a bow to finish practice.',
      setup: () => [],
      build: () => {
        const hero = runSegments([
          { move: 'stretch', loop: false, label: '1. Stretch it out' },
          { move: 'jump', label: '2. Jump warm-ups' },
          { move: 'kick', label: '3. Kick practice' },
          { move: 'punch', label: '4. Jab, cross!' },
          { move: 'run', travel: 220, loop: false, label: '5. Wind sprint' },
          { move: 'bow', label: '6. Practice complete — bow' },
        ], { startTravel: 0 });
        return { tracks: [hero], baseXs: [280], captions: true };
      },
    },
  ];


  const AGENT_USED_SCENARIOS = [];

  function ensureFigureCount(count, colors) {
    const palette = ['#1f2937', '#dc2626', '#2563eb', '#16a34a'];
    while (state.figures.length < count) {
      const idx = state.figures.length;
      const fig = makeFigure(`Figure ${idx + 1}`, clamp(120 + idx * 360, 120, W - 120), GROUND_Y, (colors && colors[idx]) || randomColor());
      for (const frame of state.frames) {
        frame.figures = frame.figures || [];
        frame.figures.push(clone(fig));
      }
      state.figures.push(clone(fig));
    }
  }

  function applyAgentBuild({ tracks, baseXs, baseYs: optsBaseYs, propsTemplates, movePropsFn, captions, title }, append) {
    if (state.playing) stopPlayback();
    commitFrame();
    const oldFrames = append ? clone(state.frames) : null;
    const oldProps = clone(state.props || []);

    const figCount = tracks.length;
    ensureFigureCount(figCount);
    const allFigures = state.figures.map(f => clone(f));

    // Align all tracks to the longest so beats stay together, holding last pose
    const total = Math.max(...tracks.map(t => t.length), 1);
    const baseY = GROUND_Y - 96;

    const jointTracks = tracks.map((samples, fi) => {
      const list = buildTrackJoints(samples, baseXs[fi] ?? W / 2, (optsBaseYs && optsBaseYs[fi] != null) ? optsBaseYs[fi] : baseY);
      const padded = [];
      for (let i = 0; i < total; i++) padded.push(list[Math.min(i, list.length - 1)]);
      return padded;
    });

    const basePropList = (append ? oldProps : (propsTemplates || []).map(p => clone(p)));
    const frames = [];
    for (let i = 0; i < total; i++) {
      const figs = allFigures.map((f, fi) => {
        const c = clone(f);
        if (jointTracks[fi]) {
          c.joints = clone(jointTracks[fi][i]);
        } else {
          c.joints = clone(f.joints);
        }
        return c;
      });
      // Background/other figures stand at default ground pose on first frame of their template
      let props = basePropList.map(p => clone(p));
      if (movePropsFn) {
        const sample = tracks[0][Math.min(i, tracks[0].length - 1)];
        props = movePropsFn(props, i, total, sample) || props;
      }
      if (captions) {
        const sample = tracks[0][Math.min(i, tracks[0].length - 1)];
        const cap = makeCaptionProp(sample.label || title || '');
        if (append) {
          // Keep captions separate so appended caption text updates cleanly
        }
        props.push(cap);
      }
      frames.push({ figures: figs, props });
    }

    if (append && oldFrames) {
      // Preserve original figures on original frames, new figures on new frames
      const paddedOld = oldFrames.map(fr => {
        const copy = clone(fr);
        const map = new Map(copy.figures.map(f => [f.id, f]));
        copy.figures = allFigures.map(f => map.get(f.id) ? clone(map.get(f.id)) : clone(f));
        return copy;
      });
      state.frames = paddedOld.concat(frames);
      loadFrame(oldFrames.length);
    } else {
      state.frames = frames;
      loadFrame(0);
    }
    captureHistory('ai-agent');
    syncUI();
    draw();
    setStatus(`AI Agent built ${total} frames — ${title}`);
    return total;
  }

  function buildSingleMoves(moveList, append) {
    if (state.playing) stopPlayback();
    const fig = selectedFigure();
    if (!fig) { toast('Select a figure first'); return 0; }

    const isChain = moveList.length > 1;
    const segments = moveList.map(m => {
      const def = AGENT_MOVES[m] || { label: m };
      // Give walk/run gentle travel when chaining so the character moves across the stage
      let travel = 0;
      if (isChain && (m === 'walk')) travel = 110;
      if (isChain && (m === 'run')) travel = 170;
      return { move: m, travel, label: `${def.label || m}` };
    });
    const samples = runSegments(segments);
    const startX = clamp(fig.joints.hip.x, 120, W - 220);
    const jointsList = buildTrackJoints(samples, startX, GROUND_Y - 96);

    // Optional opposing figure flinches for punch/kick/fight chains if one exists
    const hasOpponent = state.figures.length > 1 && moveList.some(m => m === 'punch' || m === 'kick' || m === 'fight');
    let oppJoints = null;
    if (hasOpponent) {
      const oppSegs = moveList.map(() => ({ move: 'flinch', steps: 4 }));
      const oppSamples = runSegments(oppSegs);
      const oppFig = state.figures.find(f => f.id !== fig.id) || state.figures[1];
      const ox = clamp(oppFig.joints.hip.x, 220, W - 120);
      // Loop or trim opponent flinches to match timeline length
      const raw = buildTrackJoints(oppSamples, ox, GROUND_Y - 96);
      oppJoints = jointsList.map((_, i) => clone(raw[i % raw.length]));
    }

    const figuresTemplate = state.figures.map(f => clone(f));
    const propsTemplate = clone(state.props || []);
    const newFrames = jointsList.map((joints, i) => ({
      figures: figuresTemplate.map(f => {
        const c = clone(f);
        if (c.id === fig.id) c.joints = clone(joints);
        else if (hasOpponent && oppJoints && state.figures.findIndex(x => x.id === f.id) > 0 && oppJoints[i]) {
          c.joints = clone(oppJoints[i]);
        }
        return c;
      }),
      props: clone(propsTemplate),
    }));

    if (append && state.frames.length) {
      commitFrame();
      state.frames = state.frames.concat(newFrames);
      loadFrame(state.frames.length - newFrames.length);
    } else {
      state.frames = newFrames;
      state.currentFrame = 0;
      loadFrame(0);
    }
    captureHistory('ai-agent');
    syncUI();
    draw();
    setStatus(`AI Agent animated ${newFrames.length} frames`);
    return newFrames.length;
  }

  function buildScenarioById(id, append) {
    const sc = AGENT_SCENARIOS.find(s => s.id === id) || AGENT_SCENARIOS[Math.floor(Math.random() * AGENT_SCENARIOS.length)];
    if (state.playing) stopPlayback();
    const built = sc.build();
    const makeProps = sc.props || sc.setup || (() => []);

    applyAgentBuild({
      tracks: built.tracks,
      baseXs: built.baseXs,
      baseYs: built.baseYs,
      propsTemplates: makeProps(),
      movePropsFn: sc.moveProps,
      captions: built.captions !== false,
      title: sc.title,
    }, append);

    AGENT_USED_SCENARIOS.push(sc.id);
    if (AGENT_USED_SCENARIOS.length > 4) AGENT_USED_SCENARIOS.shift();

    const beatsText = (sc.summary || '') + '\n' + (sc.summaryExtra ? sc.summaryExtra + '\n' : '');
    return { scenario: sc, text: beatsText };
  }

  function randomScenarioId(preferTags) {
    let pool = AGENT_SCENARIOS.filter(s => !AGENT_USED_SCENARIOS.includes(s.id));
    if (!pool.length) pool = AGENT_SCENARIOS.slice();
    if (preferTags && preferTags.length) {
      const tagged = pool.filter(s => preferTags.some(t => s.tags.includes(t)));
      if (tagged.length) pool = tagged;
    }
    return pool[Math.floor(Math.random() * pool.length)].id;
  }

  function agentFindMoves(text) {
    const lower = text.toLowerCase();
    const hits = [];
    for (const [key, def] of Object.entries(AGENT_MOVES)) {
      let best = -1;
      for (const kw of def.keywords) {
        const idx = lower.indexOf(kw);
        if (idx !== -1 && (best === -1 || idx < best)) best = idx;
      }
      if (best !== -1) hits.push({ key, pos: best, order: Object.keys(AGENT_MOVES).indexOf(key) });
    }
    // Scenario tags first priority for scenario phrases, unless multiple distinct moves requested
    hits.sort((a, b) => a.pos - b.pos || a.order - b.order);
    const out = [];
    for (const h of hits) {
      if (out[out.length - 1] !== h.key) out.push(h.key);
    }
    return out;
  }

  function agentFindScenario(text) {
    const lower = text.toLowerCase();
    // Match by specific tags (longer phrases first)
    const entries = [];
    for (const sc of AGENT_SCENARIOS) {
      for (const tag of sc.tags) {
        if (lower.includes(tag)) entries.push({ id: sc.id, len: tag.length });
      }
    }
    if (!entries.length) return null;
    entries.sort((a, b) => b.len - a.len);
    // "fight" is both a move and scenario: only treat as scenario when user wants two fighters / scene
    const top = entries[0];
    if (top.id === 'duel' && !/\btwo\b|duel|battle scene|fight scene|fight between|versus|\bvs\b|dojo/.test(lower) && entries.length === 1) {
      return null;
    }
    return top.id;
  }

  function agentNextTips() {
    const tips = [];
    const frameCount = state.frames.length;
    const figCount = state.figures.length;
    const propCount = (state.props || []).length;
    if (frameCount < 12) tips.push(`Your timeline has ${frameCount} frame(s). Try: "walk then jump then wave" to build a full 60+ frame sequence in one click.`);
    else tips.push(`You have ${frameCount} frames. Use In-between (T) on fast actions or Hold (H) on dramatic poses so each beat reads clearly.`);
    if (figCount < 2) tips.push('Try a two-character scene: type "fight scene" for a Dojo Duel or "chase scene" for a pursuit with two figures.');
    else tips.push(`You have ${figCount} figures on stage. Say "duel" or "chase" to give both characters choreography.`);
    if (propCount < 2) tips.push('Add story props without drawing from scratch: try "soccer" (ball + goal) or "canyon" (cliff platforms) or "heist" (treasure chest).');
    tips.push('Turn on Onion skin and press Space to preview. When a moment feels too fast, place the playhead on that frame and use Hold.');
    return tips.slice(0, 4);
  }

  function appendAgentLog(role, text, buttons) {
    const log = document.getElementById('agent-log');
    if (!log) return;
    const el = document.createElement('div');
    el.className = 'agent-msg ' + (role === 'user' ? 'user' : 'ai');
    el.textContent = text;
    if (buttons && buttons.length) {
      const row = document.createElement('div');
      row.className = 'agent-msg-actions';
      buttons.forEach(b => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'agent-act-btn';
        btn.textContent = b.label;
        btn.addEventListener('click', () => {
          if (b.prompt) runAgentPromptAndMaybeClose(b.prompt);
          else if (b.run) {
            closeAgentPanel();
            setTimeout(() => b.run(), 80);
          }
        });
        row.appendChild(btn);
      });
      el.appendChild(row);
    }
    log.appendChild(el);
    while (log.children.length > 30) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
  }

  const AGENT_MOVE_META = {
    walk: { ico: '🚶', desc: 'Smooth walking cycle with natural arm swing and leg bend.' },
    run: { ico: '🏃', desc: 'Fast sprint with forward lean, pumping arms, and high knees.' },
    jump: { ico: '🦘', desc: 'Crouch down, launch into the air, tuck legs, and land softly.' },
    wave: { ico: '👋', desc: 'Friendly raised-hand wave with a gentle head tilt.' },
    punch: { ico: '🥊', desc: 'Boxing guard, sharp jab-cross combo, and guard recovery.' },
    kick: { ico: '🦵', desc: 'High martial-arts kick with balance and follow-through.' },
    fight: { ico: '🥋', desc: 'Mixed combat sequence of strikes, blocks, and kicks.' },
    dance: { ico: '💃', desc: 'Groovy side-to-side dance with big energetic arm moves.' },
    celebrate: { ico: '🎉', desc: 'Jumping cheer with arms thrown up in victory.' },
    clap: { ico: '👏', desc: 'Rhythmic clapping cycle — great for looping applause.' },
    sit: { ico: '🪑', desc: 'Lower into a sitting position and hold to rest.' },
    bow: { ico: '🙇', desc: 'Deep respectful bow, hold for a beat, and rise back up.' },
    fall: { ico: '💫', desc: 'Lose balance, tumble backward, and lie flat on the ground.' },
    point: { ico: '👉', desc: 'Raise an arm and point ahead to draw attention.' },
    stretch: { ico: '🤸', desc: 'Side-to-side warm-up stretch with arms overhead.' },
  };
  const AGENT_SCENARIO_ICONS = {
    cliff: '🧗', chase: '🏃', duel: '🥋', soccer: '⚽',
    rescue: '🦸', party: '🎉', sneak: '🕵️', training: '💪',
  };
  const AGENT_IDEAS = [
    { ico: '🎲', title: 'Surprise Me With a Story', prompt: 'give me a scenario', desc: 'Picks a fresh scenario from 8 story themes and builds the full timeline with captions.' },
    { ico: '🚶', title: 'Walk → Jump → Wave', prompt: 'walk then jump then wave', desc: 'A ready-made mini scene: stroll in, leap high into the air, and greet the audience.' },
    { ico: '⚔️', title: 'Epic Fight + Victory', prompt: 'fight then celebrate', desc: 'Throw strikes and kicks, then throw both arms up in a victory cheer.' },
    { ico: '💫', title: 'Slapstick Comedy', prompt: 'bow then fall then stretch', desc: 'A funny chain: take a bow, faint flat on the floor, then stretch back to life.' },
    { ico: '🔁', title: 'Append a Dance', prompt: 'dance append', desc: 'Adds a dance groove AFTER your current frames so your story continues.' },
    { ico: '💡', title: 'Tips for My Animation', prompt: 'suggest next steps', desc: 'Checks your frame count, figure count, and props, then suggests what to do next.' },
    { ico: '🏃', title: 'Two-Person Chase', prompt: 'chase scene', desc: 'Builds a full pursuit scene with a runner and a chaser close behind.' },
    { ico: '🧗', title: 'Canyon Action Scene', prompt: 'canyon leap scenario', desc: 'Places canyon platforms on stage and animates a huge leap across the gap.' },
  ];

  const agentUI = { tab: 'all', q: '', chain: [], catalogCache: null };

  function getAgentCatalogItems() {
    if (agentUI.catalogCache) return agentUI.catalogCache;
    const items = [];
    for (const sc of AGENT_SCENARIOS) {
      if (!sc._meta) {
        const b = sc.build();
        const total = Math.max(...b.tracks.map(t => t.length), 1);
        const props = (sc.props || sc.setup || (() => []))() || [];
        sc._meta = { frames: total, chars: b.tracks.length, props: props.length };
      }
      const m = sc._meta;
      const tags = ['~' + m.frames + ' frames'];
      tags.push(m.chars > 1 ? m.chars + ' characters' : '1 character');
      if (m.props > 0) tags.push('Props included');
      items.push({
        kind: 'scenario', key: sc.id, ico: AGENT_SCENARIO_ICONS[sc.id] || '🎬',
        title: sc.title, desc: sc.summary, tags,
        hay: [sc.title, sc.summary, (sc.tags || []).join(' ')].join(' ').toLowerCase(),
      });
    }
    for (const [key, def] of Object.entries(AGENT_MOVES)) {
      const meta = AGENT_MOVE_META[key] || { ico: '🎬', desc: def.label };
      items.push({
        kind: 'move', key, ico: meta.ico, title: def.label, desc: meta.desc,
        tags: [key, 'Move'],
        hay: [def.label, key, meta.desc, (def.keywords || []).join(' ')].join(' ').toLowerCase(),
      });
    }
    AGENT_IDEAS.forEach((idea, i) => {
      items.push({
        kind: 'idea', key: 'idea-' + i, ico: idea.ico, title: idea.title, desc: idea.desc,
        tags: ['Prompt recipe'], prompt: idea.prompt,
        hay: [idea.title, idea.desc, idea.prompt].join(' ').toLowerCase(),
      });
    });
    agentUI.catalogCache = items;
    return items;
  }

  function getAgentAppend() {
    return !!document.getElementById('agent-append-mode')?.checked;
  }

  function updateAgentTimelineInfo() {
    const el = document.getElementById('agent-timeline-info');
    if (el) el.textContent = `${state.frames.length} frame${state.frames.length === 1 ? '' : 's'} on timeline`;
  }

  function renderAgentCatalog() {
    const grid = document.getElementById('agent-grid');
    if (!grid) return;
    const emptyEl = document.getElementById('agent-empty');
    const countEl = document.getElementById('agent-catalog-count');
    const items = getAgentCatalogItems();
    const q = agentUI.q.trim().toLowerCase();
    const words = q ? q.split(/\s+/).filter(Boolean) : [];

    const filtered = items.filter(it => {
      if (agentUI.tab === 'scenarios' && it.kind !== 'scenario') return false;
      if (agentUI.tab === 'moves' && it.kind !== 'move') return false;
      if (agentUI.tab === 'ideas' && it.kind !== 'idea') return false;
      if (agentUI.tab === 'all' && it.kind === 'idea') return false;
      if (words.length && !words.every(w => it.hay.includes(w))) return false;
      return true;
    });

    grid.innerHTML = '';
    for (const it of filtered) {
      const card = document.createElement('div');
      card.className = 'agent-card';
      card.dataset.kind = it.kind;
      card.dataset.key = it.key;

      const top = document.createElement('div');
      top.className = 'agent-card-top';
      const ico = document.createElement('div');
      ico.className = 'agent-card-ico';
      ico.textContent = it.ico;
      const titleWrap = document.createElement('div');
      const kindEl = document.createElement('div');
      kindEl.className = 'agent-card-kind';
      kindEl.textContent = it.kind === 'scenario' ? 'Scenario Story' : it.kind === 'move' ? 'Single Move' : 'Prompt Recipe';
      const titleEl = document.createElement('h3');
      titleEl.className = 'agent-card-title';
      titleEl.textContent = it.title;
      titleWrap.appendChild(kindEl);
      titleWrap.appendChild(titleEl);
      top.appendChild(ico);
      top.appendChild(titleWrap);

      const desc = document.createElement('p');
      desc.className = 'agent-card-desc';
      desc.textContent = it.desc;

      const tagsEl = document.createElement('div');
      tagsEl.className = 'agent-card-tags';
      it.tags.forEach(t => {
        const tag = document.createElement('span');
        tag.className = 'agent-tag';
        tag.textContent = t;
        tagsEl.appendChild(tag);
      });

      const actions = document.createElement('div');
      actions.className = 'agent-card-actions';
      if (it.kind === 'scenario') {
        const buildBtn = document.createElement('button');
        buildBtn.type = 'button';
        buildBtn.className = 'agent-card-btn agent-build-scenario';
        buildBtn.textContent = '🎬 Build Scenario';
        buildBtn.addEventListener('click', () => {
          const append = getAgentAppend();
          const res = buildScenarioById(it.key, append);
          appendAgentLog('ai', `🎬 ${res.scenario.title}\n\n${res.text}\n\nBuilt ${state.frames.length} frames ${append ? 'appended to' : 'on'} your timeline. Press Space to play, drag blue dots to refine poses, or Ctrl/Cmd+Z to undo.`);
          updateAgentTimelineInfo();
          agentFinishBuild(`${res.scenario.title} built (${state.frames.length} frames)`);
        });
        actions.appendChild(buildBtn);
      } else if (it.kind === 'move') {
        const chainBtn = document.createElement('button');
        chainBtn.type = 'button';
        chainBtn.className = 'agent-card-btn secondary agent-add-chain';
        const chainCount = agentUI.chain.filter(k => k === it.key).length;
        chainBtn.textContent = chainCount ? `+ Chain (${chainCount})` : '+ Chain';
        if (chainCount) chainBtn.classList.add('has-count');
        chainBtn.title = 'Add this move to the chain builder';
        chainBtn.addEventListener('click', () => {
          agentUI.chain.push(it.key);
          renderAgentChain();
          renderAgentCatalog();
        });

        const buildBtn = document.createElement('button');
        buildBtn.type = 'button';
        buildBtn.className = 'agent-card-btn agent-build-move';
        buildBtn.textContent = '▶ Animate Now';
        buildBtn.addEventListener('click', () => {
          const append = getAgentAppend();
          const n = buildSingleMoves([it.key], append);
          if (!n) return;
          appendAgentLog('ai', `Animated "${it.title}" — ${n} frames ${append ? 'appended to' : 'on'} your timeline.\n\nPress Space to play! Tip: use In-between (T) on fast moments.`);
          agentFinishBuild(`${it.title} animated (${n} frames)`);
        });
        actions.appendChild(chainBtn);
        actions.appendChild(buildBtn);
      } else {
        const runBtn = document.createElement('button');
        runBtn.type = 'button';
        runBtn.className = 'agent-card-btn agent-run-idea';
        runBtn.textContent = '✦ Run This Prompt';
        runBtn.addEventListener('click', () => runAgentPromptAndMaybeClose(it.prompt));
        actions.appendChild(runBtn);
      }

      card.appendChild(top);
      card.appendChild(desc);
      card.appendChild(tagsEl);
      card.appendChild(actions);
      grid.appendChild(card);
    }

    if (countEl) {
      const label = agentUI.tab === 'scenarios' ? 'scenario' : agentUI.tab === 'moves' ? 'move' : agentUI.tab === 'ideas' ? 'idea' : 'move or scenario';
      countEl.textContent = `${filtered.length} ${label}${filtered.length === 1 ? '' : 's'}${q ? ` matching “${agentUI.q.trim()}”` : ''}`;
    }
    if (emptyEl) {
      emptyEl.classList.toggle('hidden', filtered.length > 0);
      const e1 = document.getElementById('agent-empty-q');
      const e2 = document.getElementById('agent-empty-q2');
      if (e1) e1.textContent = agentUI.q.trim();
      if (e2) e2.textContent = agentUI.q.trim();
    }
  }

  function renderAgentChain() {
    const list = document.getElementById('agent-chain-list');
    const countEl = document.getElementById('agent-chain-count');
    const buildBtn = document.getElementById('btn-agent-build-chain');
    if (!list) return;
    list.innerHTML = '';
    if (!agentUI.chain.length) {
      const ph = document.createElement('div');
      ph.className = 'agent-chain-empty';
      ph.textContent = 'No moves yet — add Walk, then Jump, then Wave.';
      list.appendChild(ph);
    } else {
      agentUI.chain.forEach((key, idx) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'agent-chain-chip';
        chip.textContent = `${idx + 1}. ${AGENT_MOVES[key]?.label || key} ✕`;
        chip.title = 'Click to remove this step from the chain';
        chip.addEventListener('click', () => {
          agentUI.chain.splice(idx, 1);
          renderAgentChain();
          renderAgentCatalog();
        });
        list.appendChild(chip);
      });
    }
    if (countEl) countEl.textContent = String(agentUI.chain.length);
    if (buildBtn) {
      buildBtn.disabled = agentUI.chain.length === 0;
      buildBtn.textContent = agentUI.chain.length ? `✦ Build Chain (${agentUI.chain.length} move${agentUI.chain.length === 1 ? '' : 's'})` : 'Build Chain';
    }
  }

  function agentFinishBuild(message) {
    updateAgentTimelineInfo();
    if (!document.getElementById('agent-stay-open')?.checked) {
      closeAgentPanel();
      toast(message + ' — press Space to play');
    } else {
      toast(message);
    }
  }

  function runAgentPromptAndMaybeClose(text) {
    const built = runAgentPrompt(text);
    updateAgentTimelineInfo();
    if (built && !document.getElementById('agent-stay-open')?.checked) {
      closeAgentPanel();
      toast(`Built ${state.frames.length} frames — press Space to play`);
    }
  }

  function openAgentPanel() {
    const panel = document.getElementById('agent-panel');
    if (!panel) return;
    if (state.drawTool) exitDrawMode();
    if (state.playing) stopPlayback();
    panel.classList.remove('hidden');
    document.getElementById('btn-agent')?.classList.add('active-toggle');
    document.getElementById('btn-agent-top')?.classList.add('active');
    if (!document.getElementById('agent-log')?.children.length) {
      appendAgentLog('ai', `Welcome to your AI Agent! Click any card to build it, press + Chain on moves to stack them, or type your own idea below.\n\nWant advice? Try "suggest next steps" or click 💡 Ideas & Tips above.`);
    }
    updateAgentTimelineInfo();
    renderAgentCatalog();
    renderAgentChain();
    setTimeout(() => document.getElementById('agent-search')?.focus({ preventScroll: true }), 40);
  }

  function closeAgentPanel() {
    const panel = document.getElementById('agent-panel');
    if (!panel || panel.classList.contains('hidden')) return;
    panel.classList.add('hidden');
    document.getElementById('btn-agent')?.classList.remove('active-toggle');
    document.getElementById('btn-agent-top')?.classList.remove('active');
    if (document.activeElement && document.activeElement !== document.body) {
      try { document.activeElement.blur(); } catch (e) {}
    }
    draw();
  }

  function isAgentPanelOpen() {
    const panel = document.getElementById('agent-panel');
    return !!(panel && !panel.classList.contains('hidden'));
  }

  function toggleAgentPanel() {
    if (isAgentPanelOpen()) closeAgentPanel();
    else openAgentPanel();
  }

  function runAgentPrompt(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return false;
    appendAgentLog('user', text);

    const lower = text.toLowerCase();
    const append = getAgentAppend() || /\b(append|add to (the )?timeline|continue|keep existing)\b/.test(lower);
    const cleanLower = lower.replace(/\b(append|add to timeline|continue)\b/g, '').trim();

    // Help
    if (/^(help|what can you do|commands|how do you work)/.test(cleanLower)) {
      appendAgentLog('ai', 'Here is what I can do:\n\n🎬 Scenarios (story + animated timeline):\ncanyon/cliff leap, chase scene, fight duel, soccer goal, rescue, dance party, sneak/heist, training montage.\n\n🏃 Moves:\nwalk, run, jump, wave, punch, kick, fight, dance, celebrate, clap, sit, bow, fall, point, stretch.\n\n💡 Tips:\n• Search cards above or click + Chain to stack moves visually.\n• "give me a scenario" — random story + animation\n• "suggest" — next-step tips for your current animation\n• Check "Append to timeline" (or type "append") to keep your current frames.', [
        { label: '🎬 Surprise me', prompt: 'give me a scenario' },
        { label: '💡 Suggest next step', prompt: 'suggest what to do next' },
      ]);
      return false;
    }

    // Suggestions / ideas (pure advice)
    if (/\b(suggest|suggestion|next step|next steps|what should i do|tips|advice)\b/.test(cleanLower) && !/\b(build|make|animate|create)\b/.test(cleanLower)) {
      appendAgentLog('ai', 'Here is what I\'d do next:\n\n• ' + agentNextTips().join('\n\n• '), [
        { label: '🎬 Give me a scenario', prompt: 'give me a scenario' },
        { label: '🥊 Try a fight scene', prompt: 'fight scene' },
      ]);
      return false;
    }

    const wantsScenario = /\b(scenario|story|scene|plot|storyline|idea for|give me a story|short film)\b/.test(cleanLower);
    const themeScenarioId = agentFindScenario(cleanLower);
    const moves = agentFindMoves(cleanLower);

    if (themeScenarioId && (!moves.length || wantsScenario || /scene|duel|soccer|heist|chase|canyon|cliff|party|training/.test(cleanLower))) {
      const res = buildScenarioById(themeScenarioId, append);
      appendAgentLog('ai', `🎬 ${res.scenario.title}\n\n${res.text}\n\nBuilt ${state.frames.length} frames on your timeline. Press Space to play, drag blue dots to refine poses, or Ctrl/Cmd+Z to undo.`, [
        { label: '▶ Play preview', run: () => { if (!state.playing) startPlayback(); } },
        { label: '🎲 Another scenario', prompt: 'give me a different scenario' },
      ]);
      return true;
    }

    if (wantsScenario || !moves.length) {
      const scId = themeScenarioId || randomScenarioId([]);
      const res = buildScenarioById(scId, append);
      appendAgentLog('ai', `🎬 Scenario idea: ${res.scenario.title}\n\n${res.text}\n\nI built ${state.frames.length} frames on your timeline (press Space to play). Try another theme: "chase", "cliff jump", "soccer", "heist", "dance party", or "training".`, [
        { label: '🏃 Chase scene', prompt: 'chase scene' },
        { label: '🧗 Cliff jump', prompt: 'canyon leap scenario' },
        { label: '⚽ Soccer goal', prompt: 'soccer goal scenario' },
        { label: '💡 Tips for this animation', prompt: 'suggest next steps' },
      ]);
      return true;
    }

    const count = buildSingleMoves(moves, append);
    if (!count) return false;
    const names = moves.map(m => AGENT_MOVES[m].label).join(' → ');
    appendAgentLog('ai', `Animated "${names}" — ${count} frames ${append ? 'appended to your timeline' : 'on the stage'}.\n\nPress Space to play! Tip: select a frame and use In-between (T) to smooth any fast jump between poses.`, [
      { label: '▶ Play', run: () => { if (!state.playing) startPlayback(); } },
      { label: '💡 Suggest next step', prompt: 'suggest what to do next' },
    ]);
    return true;
  }


  // --- Event wiring ---
  function bind() {
    // Project
    document.getElementById('btn-new').addEventListener('click', () => {
      if (!confirm('Start a new project? Unsaved changes will be lost.')) return;
      stopPlayback();
      localStorage.removeItem(STORAGE_KEY);
      initFresh();
      setStatus('New project');
    });
    document.getElementById('btn-save').addEventListener('click', saveProject);
    document.getElementById('file-load').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) loadProjectFile(file);
      e.target.value = '';
    });
    document.getElementById('btn-export-png').addEventListener('click', exportPNGs);
    document.getElementById('btn-export-video').addEventListener('click', exportVideo);

    document.getElementById('btn-undo').addEventListener('click', undo);
    document.getElementById('btn-redo').addEventListener('click', redo);
    document.getElementById('btn-copy-pose').addEventListener('click', copyPose);
    document.getElementById('btn-paste-pose').addEventListener('click', pastePose);
    document.getElementById('btn-flip-pose').addEventListener('click', flipPose);
    document.getElementById('btn-autosave-toggle').addEventListener('click', () => {
      autosave = !autosave;
      updateAutosaveButton();
      saveSettings();
      if (autosave) { scheduleAutosave(); setStatus('Autosave enabled'); }
      else { setStatus('Autosave disabled'); }
    });

    // Figure
    document.getElementById('btn-add-figure').addEventListener('click', addFigure);
    document.getElementById('btn-delete-figure').addEventListener('click', deleteFigure);
    document.getElementById('btn-reset-pose').addEventListener('click', resetPose);
    document.getElementById('btn-rename-figure').addEventListener('click', renameSelectedFigure);

    document.getElementById('figure-color').addEventListener('input', (e) => {
      updateFigureProperty('color', e.target.value);
    });
    document.getElementById('figure-thickness').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      document.getElementById('thickness-value').textContent = v;
      updateFigureProperty('thickness', v);
    });

    // Transform
    document.getElementById('btn-maximize').addEventListener('click', () => scaleSelected(1.1));
    document.getElementById('btn-minimize').addEventListener('click', () => scaleSelected(0.9));

    document.getElementById('figure-scale').addEventListener('input', (e) => {
      const pct = Number(e.target.value);
      document.getElementById('scale-value').textContent = pct;
      setSelectedScale(pct / 100);
    });
    document.getElementById('figure-scale').addEventListener('change', () => {
      commitFrame();
      captureHistory('scale');
      syncUI();
    });

    // Bend slider: apply as a preview; commit on change
    const bendSlider = document.getElementById('figure-bend');
    bendSlider.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      document.getElementById('bend-value').textContent = v;
      applyBendToSelected(v);
    });
    bendSlider.addEventListener('change', () => {
      commitFrame();
      captureHistory('bend');
      // keep slider value as-is (shows last bend applied) but pose is now baked
      syncUI();
      setStatus('Bend applied');
    });

    document.getElementById('btn-bring-front').addEventListener('click', bringToFront);
    document.getElementById('btn-send-back').addEventListener('click', sendToBack);
    document.getElementById('btn-center-figure').addEventListener('click', centerFigure);

    // Playback
    document.getElementById('btn-play').addEventListener('click', togglePlay);
    document.getElementById('btn-play-mini').addEventListener('click', togglePlay);
    document.getElementById('btn-first').addEventListener('click', () => { if (!state.playing) goToFrame(0); });
    document.getElementById('btn-prev').addEventListener('click', () => { if (!state.playing) goToFrame(state.currentFrame - 1); });
    document.getElementById('btn-next').addEventListener('click', () => { if (!state.playing) goToFrame(state.currentFrame + 1); });
    document.getElementById('btn-last').addEventListener('click', () => { if (!state.playing) goToFrame(state.frames.length - 1); });

    document.getElementById('fps').addEventListener('input', (e) => setFps(e.target.value));
    document.getElementById('settings-fps').addEventListener('input', (e) => setFps(e.target.value));
    document.getElementById('loop').addEventListener('change', (e) => { state.loop = e.target.checked; scheduleAutosave(); });
    document.getElementById('onion-skin').addEventListener('change', (e) => { state.onion = e.target.checked; draw(); scheduleAutosave(); });
    document.getElementById('onion-opacity').addEventListener('input', (e) => {
      state.onionOpacity = Number(e.target.value) / 100;
      document.getElementById('onion-opacity-value').textContent = e.target.value;
      draw(); scheduleAutosave();
    });

    // Scene
    document.getElementById('btn-onion').addEventListener('click', () => {
      state.onion = !state.onion;
      document.getElementById('onion-skin').checked = state.onion;
      document.getElementById('btn-onion').textContent = `Onion: ${state.onion ? 'On' : 'Off'}`;
      draw(); scheduleAutosave();
    });
    document.getElementById('bg-color').addEventListener('input', (e) => setBgColor(e.target.value));
    document.getElementById('settings-bg-color').addEventListener('input', (e) => setBgColor(e.target.value));
    document.getElementById('bg-brightness').addEventListener('input', (e) => setBrightness(e.target.value));
    document.getElementById('settings-brightness').addEventListener('input', (e) => setBrightness(e.target.value));

    // Welcome & Settings
    document.getElementById('btn-start').addEventListener('click', () => {
      document.getElementById('welcome')?.classList.add('hidden');
      setTimeout(() => { applyZoom(); draw(); }, 30);
    });
    document.getElementById('btn-settings').addEventListener('click', openSettings);
    document.getElementById('btn-welcome-settings').addEventListener('click', openSettings);
    document.getElementById('btn-settings-close').addEventListener('click', closeSettings);
    document.getElementById('settings-overlay').addEventListener('click', (e) => {
      if (e.target.id === 'settings-overlay') closeSettings();
    });
    document.getElementById('btn-welcome-again').addEventListener('click', () => {
      closeSettings();
      document.getElementById('welcome')?.classList.remove('hidden');
    });
    document.getElementById('btn-tone-light').addEventListener('click', () => setTone(false));
    document.getElementById('btn-tone-dark').addEventListener('click', () => setTone(true));
    document.getElementById('settings-autosave').addEventListener('change', (e) => {
      autosave = e.target.checked;
      updateAutosaveButton(); saveSettings();
    });
    document.getElementById('settings-auto-update').addEventListener('change', (e) => {
      autoUpdate = e.target.checked;
      saveSettings();
      setStatus(autoUpdate ? 'Auto-update enabled' : 'Auto-update disabled');
    });
    document.getElementById('settings-onion').addEventListener('change', (e) => {
      state.onion = e.target.checked;
      document.getElementById('onion-skin').checked = state.onion;
      textById('btn-onion', `Onion: ${state.onion ? 'On' : 'Off'}`);
      draw(); scheduleAutosave();
    });
    document.getElementById('settings-grid').addEventListener('change', (e) => {
      state.showGrid = e.target.checked;
      document.getElementById('show-grid').checked = state.showGrid;
      draw(); scheduleAutosave();
    });
    document.getElementById('settings-ground').addEventListener('change', (e) => {
      state.showGround = e.target.checked;
      document.getElementById('show-ground').checked = state.showGround;
      draw(); scheduleAutosave();
    });
    document.getElementById('settings-snap').addEventListener('change', (e) => {
      state.snap = e.target.checked;
      updateSnapButton(); draw(); scheduleAutosave(); saveSettings();
    });
    document.getElementById('bg-image').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) handleBgImageFile(file);
      e.target.value = '';
    });
    document.getElementById('btn-clear-bg-image').addEventListener('click', clearBgImage);
    document.getElementById('show-ground').addEventListener('change', (e) => { state.showGround = e.target.checked; draw(); scheduleAutosave(); });
    document.getElementById('show-grid').addEventListener('change', (e) => { state.showGrid = e.target.checked; draw(); scheduleAutosave(); });
    document.getElementById('dark-mode').addEventListener('change', (e) => {
      state.darkMode = e.target.checked;
      applyDarkMode();
      draw();
      saveSettings();
    });

    // Frames
    document.getElementById('btn-add-frame').addEventListener('click', addFrame);
    document.getElementById('btn-duplicate-frame').addEventListener('click', duplicateFrame);
    document.getElementById('btn-delete-frame').addEventListener('click', deleteFrame);
    document.getElementById('btn-clear-frame').addEventListener('click', clearFrame);

    // Draw palette
    document.getElementById('btn-draw-menu').addEventListener('click', toggleDrawPalette);
    document.getElementById('btn-agent').addEventListener('click', toggleAgentPanel);
    document.getElementById('btn-agent-top')?.addEventListener('click', toggleAgentPanel);
    ['btn-agent-close', 'btn-agent-back', 'btn-agent-back-bottom'].forEach(id => {
      document.getElementById(id)?.addEventListener('click', closeAgentPanel);
    });
    document.getElementById('btn-agent-send').addEventListener('click', () => {
      const input = document.getElementById('agent-input');
      if (!input || !input.value.trim()) return;
      const val = input.value;
      input.value = '';
      runAgentPromptAndMaybeClose(val);
    });
    document.getElementById('agent-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        document.getElementById('btn-agent-send').click();
      }
    });
    document.querySelectorAll('.agent-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const promptText = chip.dataset.prompt || (chip.dataset.agent === 'scenario' ? 'give me a scenario' : chip.dataset.agent);
        runAgentPromptAndMaybeClose(promptText);
      });
    });

    // Full-screen Agent Studio controls: search, tabs, chain
    const searchInput = document.getElementById('agent-search');
    searchInput?.addEventListener('input', () => {
      agentUI.q = searchInput.value;
      document.getElementById('btn-agent-search-clear')?.classList.toggle('hidden', !agentUI.q);
      renderAgentCatalog();
    });
    searchInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const val = searchInput.value.trim();
        if (!val) return;
        searchInput.value = '';
        agentUI.q = '';
        document.getElementById('btn-agent-search-clear')?.classList.add('hidden');
        renderAgentCatalog();
        runAgentPromptAndMaybeClose(val);
      }
    });
    document.getElementById('btn-agent-search-clear')?.addEventListener('click', () => {
      if (searchInput) { searchInput.value = ''; searchInput.focus(); }
      agentUI.q = '';
      document.getElementById('btn-agent-search-clear').classList.add('hidden');
      renderAgentCatalog();
    });
    document.getElementById('btn-agent-ask-query')?.addEventListener('click', () => {
      const val = (searchInput?.value || agentUI.q || '').trim();
      if (!val) return;
      if (searchInput) searchInput.value = '';
      agentUI.q = '';
      document.getElementById('btn-agent-search-clear')?.classList.add('hidden');
      renderAgentCatalog();
      runAgentPromptAndMaybeClose(val);
    });
    document.querySelectorAll('.agent-tab').forEach(tabBtn => {
      tabBtn.addEventListener('click', () => {
        agentUI.tab = tabBtn.dataset.agentTab || 'all';
        document.querySelectorAll('.agent-tab').forEach(b => b.classList.toggle('active', b === tabBtn));
        renderAgentCatalog();
      });
    });
    document.getElementById('agent-append-mode')?.addEventListener('change', () => {
      // Keep "Append to timeline" discoverable via status
      if (getAgentAppend()) setStatus('Agent Append mode on — new animation will be added after current frames');
    });
    document.getElementById('btn-agent-chain-clear')?.addEventListener('click', () => {
      agentUI.chain = [];
      renderAgentChain();
      renderAgentCatalog();
    });
    document.getElementById('btn-agent-build-chain')?.addEventListener('click', () => {
      if (!agentUI.chain.length) return;
      const list = agentUI.chain.slice();
      const append = getAgentAppend();
      const n = buildSingleMoves(list, append);
      if (!n) return;
      const names = list.map(m => AGENT_MOVES[m]?.label || m).join(' → ');
      appendAgentLog('ai', `Chain animated: ${names} — ${n} frames ${append ? 'appended to' : 'on'} your timeline.\n\nPress Space to play!`);
      agentUI.chain = [];
      renderAgentChain();
      renderAgentCatalog();
      agentFinishBuild(`Chain built (${n} frames)`);
    });

    // Keep all keyboard events inside the full-screen Agent from triggering stage shortcuts
    document.getElementById('agent-panel')?.addEventListener('keydown', (e) => {
      e.stopPropagation();
    });
    // Capture Escape (even inside inputs) and A shortcut to close the Agent cleanly
    window.addEventListener('keydown', (e) => {
      if (!isAgentPanelOpen()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeAgentPanel();
        return;
      }
      if ((e.key === 'a' || e.key === 'A') && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.closest('input, textarea, select')) {
        e.preventDefault();
        e.stopPropagation();
        closeAgentPanel();
      }
    }, true);

    document.getElementById('btn-draw-none').addEventListener('click', exitDrawMode);
    document.querySelectorAll('.draw-opt').forEach(btn => {
      btn.addEventListener('click', () => {
        const tool = btn.dataset.draw;
        if (state.drawTool === tool && tool !== 'text') exitDrawMode();
        else setDrawTool(tool);
      });
    });
    document.getElementById('draw-color').addEventListener('input', (e) => { state.drawColor = e.target.value; saveSettings(); });
    document.getElementById('draw-thickness').addEventListener('input', (e) => { state.drawThickness = Number(e.target.value); saveSettings(); });
    document.getElementById('btn-delete-prop').addEventListener('click', deleteProp);
    document.getElementById('btn-duplicate-prop').addEventListener('click', duplicateProp);
    document.getElementById('btn-prop-front').addEventListener('click', bringPropFront);
    document.getElementById('btn-prop-back').addEventListener('click', sendPropBack);
    document.getElementById('prop-fill').addEventListener('input', (e) => updatePropProperty('fill', e.target.value));
    document.getElementById('prop-stroke').addEventListener('input', (e) => updatePropProperty('stroke', e.target.value));

    function setPropSize(v) {
      const p = selectedProp(); if (!p) return;
      v = clamp(Math.round(v), 10, 400);
      if (p.type === 'freehand') {
        const ratio = v / Math.max(8, p.w || 8);
        if (p.points) p.points = p.points.map(pt => ({ x: pt.x * ratio, y: pt.y * ratio }));
        p.w = Math.max(8, (p.w || 8) * ratio);
        p.h = Math.max(8, (p.h || 8) * ratio);
      }
      else if (p.type === 'line') { p.w = v * 2.2; p.h = 0; }
      else if (p.type === 'text') { p.h = Math.max(20, Math.round(v * 0.55)); p.w = Math.max(40, Math.round(v * 1.8)); }
      else if (p.type === 'rect') { const ratio = (p.h || 60) / (p.w || 60); p.w = v; p.h = Math.max(10, Math.round(v * ratio)); }
      else { p.w = v; p.h = v; }
      const sizeEl = document.getElementById('prop-size');
      const sizeVal = document.getElementById('prop-size-value');
      if (sizeEl) sizeEl.value = clamp(v, 10, 260);
      if (sizeVal) sizeVal.textContent = v;
      commitFrame(); draw(); syncPropInspectorLive(); scheduleAutosave();
    }

    document.getElementById('prop-size').addEventListener('input', (e) => {
      setPropSize(Number(e.target.value));
    });
    document.getElementById('prop-size').addEventListener('change', () => { commitFrame(); captureHistory('prop-size'); });
    document.getElementById('btn-prop-bigger').addEventListener('click', () => {
      const p = selectedProp(); if (!p) { setStatus('No shape selected'); return; }
      setPropSize((p.w || 60) + 10);
      commitFrame(); captureHistory('prop-size');
    });
    document.getElementById('btn-prop-smaller').addEventListener('click', () => {
      const p = selectedProp(); if (!p) { setStatus('No shape selected'); return; }
      setPropSize((p.w || 60) - 10);
      commitFrame(); captureHistory('prop-size');
    });
    document.getElementById('prop-rotation').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      document.getElementById('prop-rot-value').textContent = v;
      updatePropProperty('rotation', v);
    });
    document.getElementById('prop-rotation').addEventListener('change', () => { commitFrame(); captureHistory('prop-rotate'); });

    // Stage maximize / minimize (presentation mode)
    document.getElementById('btn-stage-maximize').addEventListener('click', () => setStageMaximized(true));
    document.getElementById('btn-stage-minimize').addEventListener('click', () => setStageMaximized(false));
    document.getElementById('btn-present-play').addEventListener('click', togglePlay);
    document.getElementById('btn-present-prev').addEventListener('click', () => { if (!state.playing) goToFrame(state.currentFrame - 1); });
    document.getElementById('btn-present-next').addEventListener('click', () => { if (!state.playing) goToFrame(state.currentFrame + 1); });
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && document.body.classList.contains('stage-maximized')) setStageMaximized(false);
    });

    // Advanced actions
    document.getElementById('btn-snap').addEventListener('click', () => {
      state.snap = !state.snap; updateSnapButton(); saveSettings();
      setStatus(state.snap ? 'Snap on' : 'Snap off');
    });
    document.getElementById('btn-help').addEventListener('click', showHelp);
    document.getElementById('btn-tween').addEventListener('click', askTween);
    document.getElementById('btn-hold').addEventListener('click', askHold);
    document.getElementById('btn-reverse').addEventListener('click', reverseFrames);
    document.getElementById('btn-pingpong').addEventListener('click', pingPongFrames);
    document.getElementById('btn-preset').addEventListener('click', askPreset);
    document.getElementById('btn-rot-left').addEventListener('click', () => rotateSelected(-15));
    document.getElementById('btn-rot-right').addEventListener('click', () => rotateSelected(15));
    document.getElementById('btn-coach-close').addEventListener('click', () => {
      document.getElementById('coach').classList.add('hidden'); saveSettings();
    });
    document.getElementById('modal-ok').addEventListener('click', submitModal);
    document.getElementById('modal-cancel').addEventListener('click', () => closeModal(null));
    document.getElementById('modal-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); submitModal(); }
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !document.getElementById('modal').classList.contains('hidden')) closeModal(null);
    });
    document.querySelectorAll('.section-toggle').forEach(h => {
      h.addEventListener('click', () => {
        const sec = h.closest('.panel-section');
        if (sec) { sec.classList.toggle('open'); saveSettings(); }
      });
    });

    // Zoom
    document.getElementById('btn-zoom-in').addEventListener('click', () => { state.zoom = clamp(state.zoom + 0.1, 0.5, 2); applyZoom(); saveSettings(); });
    document.getElementById('btn-zoom-out').addEventListener('click', () => { state.zoom = clamp(state.zoom - 0.1, 0.5, 2); applyZoom(); saveSettings(); });
    document.getElementById('btn-zoom-reset').addEventListener('click', () => { state.zoom = 1; applyZoom(); saveSettings(); });


    // Canvas pointer
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointerleave', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.target.closest('input, textarea, select')) return;
      const mod = e.metaKey || e.ctrlKey;

      if (mod && (e.key === 'z' || e.key === 'Z') && !e.shiftKey) { e.preventDefault(); undo(); return; }
      if (mod && (e.key === 'y' || e.key === 'Y' || ((e.key === 'z' || e.key === 'Z') && e.shiftKey))) { e.preventDefault(); redo(); return; }
      if (mod && (e.key === 's' || e.key === 'S')) { e.preventDefault(); saveProject(); return; }

      if (!mod && (e.key === '?' || (e.key === '/' && e.shiftKey))) { e.preventDefault(); showHelp(); return; }
      if (e.key === 'Escape' && !document.getElementById('settings-overlay').classList.contains('hidden')) { e.preventDefault(); closeSettings(); return; }
      if (e.key === 'Escape' && document.body.classList.contains('stage-maximized')) { e.preventDefault(); setStageMaximized(false); return; }
      if (e.key === 'Escape' && state.drawTool) { e.preventDefault(); exitDrawMode(); return; }
      if (!mod && (e.key === 'm' || e.key === 'M')) { e.preventDefault(); toggleStageMaximize(); return; }
      if (e.code === 'Space') { e.preventDefault(); togglePlay(); return; }
      if (state.playing) return; // block edits during playback

      if (e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        const d = e.key === 'ArrowRight' ? [2, 0] : e.key === 'ArrowLeft' ? [-2, 0] : e.key === 'ArrowUp' ? [0, -2] : [0, 2];
        nudgeSelection(d[0], d[1]);
        return;
      }
      if (e.key === 'ArrowRight') { e.preventDefault(); goToFrame(state.currentFrame + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); goToFrame(state.currentFrame - 1); }
      else if (e.key === 'n' || e.key === 'N') { addFrame(); }
      else if (e.key === 'd' || e.key === 'D') { duplicateFrame(); }
      else if (e.key === 't' || e.key === 'T') { askTween(); }
      else if (e.key === 'h' || e.key === 'H') { askHold(); }
      else if (e.key === 'c' || e.key === 'C') { copyPose(); }
      else if (e.key === 'v' || e.key === 'V') { pastePose(); }
      else if (e.key === 'f' || e.key === 'F') { flipPose(); }
      else if (e.key === 'e' || e.key === 'E') { toggleDrawPalette(); }
      else if (e.key === 'a' || e.key === 'A') { toggleAgentPanel(); }
      else if (e.key === '[') { const p = selectedProp(); if (p) { document.getElementById('btn-prop-smaller').click(); } }
      else if (e.key === ']') { const p = selectedProp(); if (p) { document.getElementById('btn-prop-bigger').click(); } }
      else if (e.key === '+' || e.key === '=') { scaleSelected(1.1); }
      else if (e.key === '-' || e.key === '_') { scaleSelected(0.9); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && e.shiftKey) { e.preventDefault(); deleteFrame(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && !e.shiftKey) {
        // delete selected shape if any (and no figure joint drag)
        const p = selectedProp();
        if (p && document.activeElement === document.body) { e.preventDefault(); deleteProp(); }
      }
      else if (e.key === 'Home') { e.preventDefault(); goToFrame(0); }
      else if (e.key === 'End') { e.preventDefault(); goToFrame(state.frames.length - 1); }
    });
  }

  function initFresh() {
    const f1 = makeFigure('Figure 1', W / 2, GROUND_Y, '#1f2937');
    state.figures = [f1];
    state.props = [];
    state.selectedFigureId = f1.id;
    state.selectedPropId = null;
    state.frames = [{ figures: snapshotFigures(), props: [] }];
    state.currentFrame = 0;
    state.bgImageData = null;
    bgImageEl = null;
    state.onion = true;
    state.onionOpacity = 0.18;
    state.loop = true;
    state.showGround = true;
    state.showGrid = false;
    state.bgColor = '#ffffff';
    state.bgBrightness = 100;
    state.darkMode = true;
    state.fps = 12;
    history = [];
    historyIndex = -1;
    applyDarkMode();
    applyZoom();
    syncUI();
    draw();
    captureHistory('init');
  }

  // --- Start ---
  loadSettings();
  bind();
  if (savedSections) {
    document.querySelectorAll('.panel-section[data-section]').forEach(sec => {
      if (Object.prototype.hasOwnProperty.call(savedSections, sec.dataset.section)) {
        sec.classList.toggle('open', !!savedSections[sec.dataset.section]);
      }
    });
  }
  if (savedCoachHidden) document.getElementById('coach')?.classList.add('hidden');
  const dc = document.getElementById('draw-color'); if (dc) dc.value = state.drawColor;
  const dt = document.getElementById('draw-thickness'); if (dt) dt.value = state.drawThickness;
  updateSnapButton();
  const restored = loadAutosave();
  if (!restored) {
    initFresh();
  } else {
    setStatus('Recovered autosaved project');
  }
  updateAutosaveButton();
  syncSettingsUI();
  applyDarkMode();
  applyZoom();
  updateFrameChrome();
  initPWA();
  if (autoUpdate) updateApp(false);
})();
