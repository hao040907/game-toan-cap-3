import { auth, db } from "./firebase-config.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc,
  updateDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { audio } from "./audio.js";

// ===== HÌNH NHÂN VẬT NAM / NỮ (SVG) =====
const CHAR_SVG = {
  male: `<svg viewBox="0 0 100 100">
    <circle cx="50" cy="50" r="46" fill="#dbeafe"/>
    <path d="M22 92 C24 68 76 68 78 92 Z" fill="#2563eb"/>
    <circle cx="50" cy="44" r="22" fill="#fed7aa"/>
    <path d="M26 42 C28 18 72 18 74 42 C66 30 36 30 26 42 Z" fill="#1e293b"/>
    <circle cx="42" cy="46" r="3" fill="#0f172a"/>
    <circle cx="58" cy="46" r="3" fill="#0f172a"/>
    <path d="M43 55 Q50 61 57 55" stroke="#0f172a" stroke-width="2.5" fill="none" stroke-linecap="round"/>
  </svg>`,
  female: `<svg viewBox="0 0 100 100">
    <circle cx="50" cy="50" r="46" fill="#fce7f3"/>
    <path d="M24 44 C20 72 28 84 36 86 L64 86 C72 84 80 72 76 44 Z" fill="#451a03"/>
    <path d="M24 92 C28 68 72 68 76 92 Z" fill="#ec4899"/>
    <circle cx="50" cy="44" r="21" fill="#fed7aa"/>
    <path d="M28 42 C32 18 68 18 72 42 C60 28 40 28 28 42 Z" fill="#451a03"/>
    <circle cx="42" cy="46" r="3" fill="#0f172a"/>
    <circle cx="58" cy="46" r="3" fill="#0f172a"/>
    <path d="M43 55 Q50 61 57 55" stroke="#0f172a" stroke-width="2.5" fill="none" stroke-linecap="round"/>
  </svg>`
};

// ===== TRẠNG THÁI GAME =====
const state = {
  uid: null,
  profile: null,
  authMode: "login",
  selectedGender: "male",
  currentGrade: null,
  mapData: null,
  nodeIndex: {},
  activePath: ["start"],
  isDashing: false
};

// ===== DOM HELPER =====
const $ = (id) => document.getElementById(id);

function showScreen(id) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  $(id).classList.add("active");
}

function showToast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => t.classList.add("hidden"), 2500);
}

function renderMath(el) {
  if (window.renderMathInElement) {
    window.renderMathInElement(el, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "$", right: "$", display: false }
      ],
      throwOnError: false
    });
  }
}

function todayStr() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function yesterdayStr() {
  const d = new Date(Date.now() - 86400000);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function normalizeShortAns(str) {
  return String(str ?? "")
    .trim()
    .replace(/\s+/g, "")
    .replace(/,/g, ".");
}

function checkShortAnswer(userInput, acceptedList) {
  const userNorm = normalizeShortAns(userInput);
  if (!userNorm) return false;
  const accepted = (Array.isArray(acceptedList) ? acceptedList : [acceptedList]).map(normalizeShortAns);
  return accepted.includes(userNorm);
}

// ===== KHỞI TẠO SỰ KIỆN GIAO DIỆN =====
function initUI() {
  $("preview-male").innerHTML = CHAR_SVG.male;
  $("preview-female").innerHTML = CHAR_SVG.female;

  document.addEventListener(
    "pointerdown",
    () => {
      if (state.profile && audio.bgmLevel > 0) audio.startBgm();
    },
    { once: true }
  );

  $("tab-login").onclick = () => switchAuthTab("login");
  $("tab-register").onclick = () => switchAuthTab("register");

  document.querySelectorAll(".gender-option").forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll(".gender-option").forEach((b) => b.classList.remove("selected"));
      btn.classList.add("selected");
      state.selectedGender = btn.dataset.gender;
    };
  });

  $("auth-form").onsubmit = handleAuthSubmit;

  document.querySelectorAll(".class-card").forEach((card) => {
    card.onclick = () => {
      audio.playClick();
      openGradeMap(Number(card.dataset.grade));
    };
  });

  $("btn-back-home").onclick = () => {
    audio.playClick();
    renderHome();
    showScreen("screen-home");
  };
  $("btn-dash-start").onclick = () => dashBackTo(0);

  $("btn-open-settings").onclick = () => {
    audio.playClick();
    $("modal-settings").classList.remove("hidden");
  };

  $("slider-bgm").oninput = (e) => {
    const val = Number(e.target.value);
    $("val-bgm").textContent = `${val} / 10`;
    audio.setBgmLevel(val);
    saveSettings();
  };

  $("slider-sfx").oninput = (e) => {
    const val = Number(e.target.value);
    $("val-sfx").textContent = `${val} / 10`;
    audio.setSfxLevel(val);
    audio.playClick();
    saveSettings();
  };

  $("btn-logout").onclick = async () => {
    audio.stopBgm();
    await signOut(auth);
    $("modal-settings").classList.add("hidden");
  };

  document.querySelectorAll(".close-modal").forEach((btn) => {
    btn.onclick = () => {
      audio.playClick();
      $(btn.dataset.close).classList.add("hidden");
    };
  });

  window.addEventListener("resize", () => {
    if ($("screen-map").classList.contains("active")) drawDashedLines();
  });
}

function switchAuthTab(mode) {
  state.authMode = mode;
  $("tab-login").classList.toggle("active", mode === "login");
  $("tab-register").classList.toggle("active", mode === "register");
  $("register-fields").classList.toggle("hidden", mode === "login");
  $("btn-auth-submit").textContent = mode === "login" ? "Đăng nhập" : "Tạo tài khoản & Bắt đầu";
  $("auth-error").classList.add("hidden");
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const email = $("input-email").value.trim();
  const password = $("input-password").value;
  const errEl = $("auth-error");
  errEl.classList.add("hidden");

  try {
    if (state.authMode === "register") {
      const name = $("input-name").value.trim() || "Chiến binh Toán";
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const newProfile = {
        name,
        gender: state.selectedGender,
        level: 1,
        xp: 0,
        coin: 50,
        streak: 0,
        lastStudyDate: null,
        lastClass: null,
        currentNode: null,
        settings: { bgmVolume: 7, sfxVolume: 8 },
        completedNodes: [],
        examScores: {}
      };
      await setDoc(doc(db, "users", cred.user.uid), newProfile);
      state.profile = newProfile;
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
  } catch (err) {
    errEl.textContent = translateAuthError(err.code);
    errEl.classList.remove("hidden");
  }
}

function translateAuthError(code) {
  if (code === "auth/email-already-in-use") return "Email này đã được đăng ký trước đó.";
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "Email hoặc mật khẩu chưa đúng.";
  }
  if (code === "auth/weak-password") return "Mật khẩu cần ít nhất 6 ký tự.";
  return "Có lỗi xảy ra (" + code + "). Hãy kiểm tra lại kết nối và cấu hình Firebase.";
}

// ===== LẮNG NGHE TRẠNG THÁI ĐĂNG NHẬP =====
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    state.uid = null;
    state.profile = null;
    $("top-hud").classList.add("hidden");
    showScreen("screen-auth");
    return;
  }

  state.uid = user.uid;
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);

  if (snap.exists()) {
    state.profile = snap.data();
    if (!state.profile.examScores) state.profile.examScores = {};
    if (!state.profile.completedNodes) state.profile.completedNodes = [];
  } else {
    state.profile = {
      name: user.email.split("@")[0],
      gender: "male",
      level: 1,
      xp: 0,
      coin: 50,
      streak: 0,
      lastStudyDate: null,
      lastClass: null,
      currentNode: null,
      settings: { bgmVolume: 7, sfxVolume: 8 },
      completedNodes: [],
      examScores: {}
    };
    await setDoc(ref, state.profile);
  }

  applySettingsUI();
  renderHUD();
  renderHome();
  $("top-hud").classList.remove("hidden");
  showScreen("screen-home");
});

function applySettingsUI() {
  const s = state.profile.settings || { bgmVolume: 7, sfxVolume: 8 };
  $("slider-bgm").value = s.bgmVolume;
  $("val-bgm").textContent = `${s.bgmVolume} / 10`;
  $("slider-sfx").value = s.sfxVolume;
  $("val-sfx").textContent = `${s.sfxVolume} / 10`;
  audio.setBgmLevel(s.bgmVolume);
  audio.setSfxLevel(s.sfxVolume);
}

let saveSettingsTimer = null;
function saveSettings() {
  if (!state.uid || !state.profile) return;
  state.profile.settings = {
    bgmVolume: audio.bgmLevel,
    sfxVolume: audio.sfxLevel
  };
  clearTimeout(saveSettingsTimer);
  saveSettingsTimer = setTimeout(() => {
    updateDoc(doc(db, "users", state.uid), { settings: state.profile.settings });
  }, 400);
}

function renderHUD() {
  const p = state.profile;
  $("hud-avatar").innerHTML = CHAR_SVG[p.gender || "male"];
  $("hud-name").textContent = p.name;
  $("hud-lv").textContent = `LV ${p.level}`;
  $("hud-xp-fill").style.width = `${p.xp % 100}%`;
  $("hud-coin").textContent = p.coin;
  $("hud-streak").textContent = p.streak;
}

function renderHome() {
  const p = state.profile;
  $("home-character").innerHTML = CHAR_SVG[p.gender || "male"];
  $("home-greeting").textContent = p.lastClass
    ? `Chào ${p.name}! Tiếp tục chinh phục Lớp ${p.lastClass} nhé!`
    : `Chào ${p.name}! Chọn một lớp để bắt đầu hành trình!`;

  document.querySelectorAll(".class-card").forEach((card) => {
    const g = Number(card.dataset.grade);
    card.classList.toggle("glow-active", p.lastClass === g);
  });
}

// ===== TẢI & DỰNG BẢN ĐỒ TỪ DƯỚI LÊN TRÊN =====
async function openGradeMap(grade) {
  try {
    const res = await fetch(`data/map_${grade}.json?v=2`);
    if (!res.ok) throw new Error("Chưa có dữ liệu");
    state.mapData = await res.json();
  } catch {
    showToast(`Nội dung Lớp ${grade} đang được cập nhật! Hãy thử Lớp 10 trước nhé.`);
    return;
  }

  state.currentGrade = grade;
  indexMapNodes(state.mapData.root, null);

  const savedNode = state.profile.currentNode;
  if (state.profile.lastClass === grade && savedNode && state.nodeIndex[savedNode]) {
    state.activePath = buildPathToNode(savedNode);
  } else {
    state.activePath = [state.mapData.root.id];
  }

  state.profile.lastClass = grade;
  state.profile.currentNode = state.activePath[state.activePath.length - 1];
  updateDoc(doc(db, "users", state.uid), {
    lastClass: grade,
    currentNode: state.profile.currentNode
  });

  renderMap();
  showScreen("screen-map");
}

function indexMapNodes(node, parentId) {
  if (parentId === null) state.nodeIndex = {};
  state.nodeIndex[node.id] = { node, parentId };
  if (node.children) {
    node.children.forEach((child) => indexMapNodes(child, node.id));
  }
  if (node.steps) {
    node.steps.forEach((step) => indexMapNodes(step, node.id));
  }
}

function buildPathToNode(nodeId) {
  const path = [];
  let cur = nodeId;
  while (cur && state.nodeIndex[cur]) {
    path.unshift(cur);
    cur = state.nodeIndex[cur].parentId;
  }
  return path;
}

function isCompleted(id) {
  return (state.profile.completedNodes || []).includes(id);
}

function getLockStatus(node) {
  const reqs = node.requires || [];
  if (reqs.length === 0) return { unlocked: true, done: 0, total: 0 };
  const done = reqs.filter((r) => isCompleted(r)).length;
  return { unlocked: done >= reqs.length, done, total: reqs.length };
}

function renderMap() {
  const rowsEl = $("map-rows");
  rowsEl.innerHTML = "";
  const currentId = state.activePath[state.activePath.length - 1];

  // Breadcrumb
  const bcEl = $("map-breadcrumb");
  bcEl.innerHTML = "";
  state.activePath.forEach((id, idx) => {
    const info = state.nodeIndex[id];
    const span = document.createElement("span");
    span.className = "crumb-item";
    span.textContent = info.node.shortTitle || info.node.title;
    if (idx < state.activePath.length - 1) {
      span.onclick = () => dashBackTo(idx);
    }
    bcEl.appendChild(span);
    if (idx < state.activePath.length - 1) {
      const sep = document.createElement("span");
      sep.textContent = "›";
      sep.style.color = "#94a3b8";
      bcEl.appendChild(sep);
    }
  });

  // 1. Các tầng đã đi qua từ dưới lên
  state.activePath.forEach((id, idx) => {
    const info = state.nodeIndex[id];
    const row = document.createElement("div");
    row.className = "map-row" + (idx < state.activePath.length - 1 ? " ancestor-row" : "");
    row.appendChild(createNodeElement(info.node, id === currentId, idx));
    rowsEl.appendChild(row);
  });

  // 2. Các nhánh con phía trên nút đang đứng (hỗ trợ tách tầng theo tier/afterNode)
  const currentNode = state.nodeIndex[currentId].node;

  if (currentNode.children && currentNode.children.length > 0) {
    const normalChildren = currentNode.children.filter((c) => !c.tier || c.tier === 1);
    const tier2Children = currentNode.children.filter((c) => c.tier === 2);
    const tier3Children = currentNode.children.filter((c) => c.tier === 3);

    if (normalChildren.length > 0) {
      const r1 = document.createElement("div");
      r1.className = "map-row";
      normalChildren.forEach((child) => {
        r1.appendChild(createNodeElement(child, false, null, child.afterNode || currentId));
      });
      rowsEl.appendChild(r1);
    }
    if (tier2Children.length > 0) {
      const r2 = document.createElement("div");
      r2.className = "map-row";
      tier2Children.forEach((child) => {
        r2.appendChild(createNodeElement(child, false, null, child.afterNode || currentId));
      });
      rowsEl.appendChild(r2);
    }
    if (tier3Children.length > 0) {
      const r3 = document.createElement("div");
      r3.className = "map-row";
      tier3Children.forEach((child) => {
        r3.appendChild(createNodeElement(child, false, null, child.afterNode || currentId));
      });
      rowsEl.appendChild(r3);
    }
  } else if (currentNode.steps && currentNode.steps.length > 0) {
    const theory = currentNode.steps.find((s) => s.type === "theory");
    const exercise = currentNode.steps.find((s) => s.type === "exercise");
    const extras = currentNode.steps.filter((s) => s.type === "hard" || s.type === "tadao");

    if (theory) {
      const r1 = document.createElement("div");
      r1.className = "map-row";
      r1.appendChild(createNodeElement(theory, false, null, currentId));
      rowsEl.appendChild(r1);
    }
    if (exercise) {
      const r2 = document.createElement("div");
      r2.className = "map-row";
      r2.appendChild(createNodeElement(exercise, false, null, theory ? theory.id : currentId));
      rowsEl.appendChild(r2);
    }
    if (extras.length > 0) {
      const r3 = document.createElement("div");
      r3.className = "map-row";
      extras.forEach((ex) => {
        r3.appendChild(createNodeElement(ex, false, null, exercise ? exercise.id : currentId));
      });
      rowsEl.appendChild(r3);
    }
  }

  requestAnimationFrame(() => {
    drawDashedLines();
    $("map-scroll").scrollTop = 0;
  });
}

function createNodeElement(node, isHere, ancestorIdx, connectFromId = null) {
  const wrap = document.createElement("div");
  wrap.className = "node-wrap";
  wrap.dataset.nodeId = node.id;
  if (connectFromId) wrap.dataset.connectFrom = connectFromId;
  else if (ancestorIdx > 0) wrap.dataset.connectFrom = state.activePath[ancestorIdx - 1];

  const lock = getLockStatus(node);
  const done = isCompleted(node.id);

  const ringBox = document.createElement("div");
  ringBox.className = "node-ring-box";

  if (lock.total >= 2) {
    ringBox.innerHTML = buildMultiLockRingSVG(lock.done, lock.total);
  }

  const btn = document.createElement("button");
  btn.className = "node-btn " + getNodeColorClass(node.type, done, lock.unlocked);
  btn.innerHTML = lock.unlocked ? getNodeIcon(node.type, done) : "🔒";
  btn.onclick = () => handleNodeClick(node, ancestorIdx, lock);
  ringBox.appendChild(btn);

  if (isHere) {
    const token = document.createElement("div");
    token.className = "char-token";
    token.innerHTML = CHAR_SVG[state.profile.gender || "male"];
    ringBox.appendChild(token);
  }

  wrap.appendChild(ringBox);

  const label = document.createElement("div");
  label.className = "node-label";
  label.textContent = node.title;
  wrap.appendChild(label);

  if (lock.total >= 2 && !done) {
    const sub = document.createElement("div");
    sub.className = "node-lock-count";
    sub.textContent = `🔑 ${lock.done}/${lock.total} khóa`;
    wrap.appendChild(sub);
  }

  return wrap;
}

function buildMultiLockRingSVG(done, total) {
  const r = 36;
  const c = 2 * Math.PI * r;
  const gap = 8;
  const segLen = Math.max(4, c / total - gap);
  let circles = "";

  for (let i = 0; i < total; i++) {
    const offset = -(i * (c / total));
    const color = i < done ? "#22c55e" : "#cbd5e1";
    circles += `<circle cx="41" cy="41" r="${r}" fill="none" stroke="${color}" stroke-width="5.5"
      stroke-linecap="round" stroke-dasharray="${segLen} ${c - segLen}" stroke-dashoffset="${offset}" />`;
  }
  return `<svg class="lock-ring-svg" viewBox="0 0 82 82">${circles}</svg>`;
}

function getNodeColorClass(type, done, unlocked) {
  if (!unlocked) return "node-locked";
  if (done && ["theory", "exercise", "hard", "tadao", "review", "exam_pack"].includes(type)) {
    return "node-completed";
  }
  const map = {
    start: "node-start",
    branch: "node-branch",
    theory: "node-theory",
    exercise: "node-exercise",
    hard: "node-hard",
    tadao: "node-tadao",
    review: "node-review",
    exam_pack: "node-exam_pack"
  };
  return map[type] || "node-branch";
}

function getNodeIcon(type, done) {
  if (done && ["theory", "exercise", "hard", "tadao", "review", "exam_pack"].includes(type)) return "✓";
  const icons = {
    start: "🚩",
    branch: "📘",
    theory: "📖",
    exercise: "✏️",
    hard: "🔥",
    tadao: "⚡",
    review: "🏆",
    exam_pack: "📝"
  };
  return icons[type] || "⭐";
}

function drawDashedLines() {
  const svg = $("map-lines");
  const stageRect = $("map-stage").getBoundingClientRect();
  svg.setAttribute("width", stageRect.width);
  svg.setAttribute("height", stageRect.height);
  svg.innerHTML = "";

  document.querySelectorAll(".node-wrap[data-connect-from]").forEach((childEl) => {
    const parentId = childEl.dataset.connectFrom;
    const parentEl = document.querySelector(`.node-wrap[data-node-id="${parentId}"]`);
    if (!parentEl) return;

    const pBtn = parentEl.querySelector(".node-btn").getBoundingClientRect();
    const cBtn = childEl.querySelector(".node-btn").getBoundingClientRect();

    const x1 = pBtn.left + pBtn.width / 2 - stageRect.left;
    const y1 = pBtn.top + pBtn.height / 2 - stageRect.top;
    const x2 = cBtn.left + cBtn.width / 2 - stageRect.left;
    const y2 = cBtn.top + cBtn.height / 2 - stageRect.top;

    const midY = (y1 + y2) / 2;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "#94a3b8");
    path.setAttribute("stroke-width", "3.5");
    path.setAttribute("stroke-dasharray", "8 7");
    path.setAttribute("stroke-linecap", "round");
    svg.appendChild(path);
  });
}

// ===== XỬ LÝ DI CHUYỂN & LƯỚT LÙI =====
async function handleNodeClick(node, ancestorIdx, lock) {
  if (state.isDashing) return;

  if (!lock.unlocked) {
    audio.playWrong();
    showToast(
      lock.total >= 2
        ? `Cần mở đủ ${lock.total} khóa (hiện có ${lock.done}/${lock.total}) để mở mục này!`
        : "Hãy hoàn thành ô phía dưới trước để mở khóa ô này!"
    );
    return;
  }

  if (ancestorIdx !== null && ancestorIdx < state.activePath.length - 1) {
    await dashBackTo(ancestorIdx);
    return;
  }

  if (node.type === "branch" || node.type === "start") {
    if (state.activePath[state.activePath.length - 1] === node.id) return;
    if ((!node.children || node.children.length === 0) && (!node.steps || node.steps.length === 0)) {
      showToast("Nội dung phần này đang được biên soạn!");
      return;
    }
    audio.playClick();
    state.activePath.push(node.id);
    saveCurrentNode(node.id);
    renderMap();
    return;
  }

  if (node.file) {
    audio.playClick();
    openContentFile(node);
  } else {
    showToast("Nội dung ô này đang được biên soạn!");
  }
}

async function dashBackTo(targetIndex) {
  if (state.isDashing || state.activePath.length - 1 <= targetIndex) return;
  state.isDashing = true;

  while (state.activePath.length - 1 > targetIndex) {
    state.activePath.pop();
    audio.playDash();
    renderMap();
    await new Promise((r) => setTimeout(r, 200));
  }

  saveCurrentNode(state.activePath[state.activePath.length - 1]);
  state.isDashing = false;
}

function saveCurrentNode(nodeId) {
  state.profile.currentNode = nodeId;
  updateDoc(doc(db, "users", state.uid), { currentNode: nodeId });
}

// ===== MỞ FILE JSON NỘI DUNG =====
async function openContentFile(node) {
  try {
    const res = await fetch(`${node.file}?v=2`);
    if (!res.ok) throw new Error("Không tìm thấy file");
    const data = await res.json();

    $("content-title").textContent = data.title || node.title;
    $("modal-content").classList.remove("hidden");

    if (data.mode === "theory" || data.mode === "tadao") {
      renderTheoryView(node, data);
    } else if (data.mode === "quiz") {
      startQuizView(node, data);
    } else if (data.mode === "exam_pack") {
      renderExamPackMenu(node, data);
    } else if (data.mode === "exam_343") {
      startExam343View(node, data, null);
    }
  } catch {
    showToast("Chưa có file nội dung cho ô này (" + node.file + ")");
  }
}

function renderTheoryView(node, data) {
  const body = $("content-body");
  const isTadao = data.mode === "tadao";
  body.innerHTML = (data.sections || [])
    .map(
      (sec) => `
      <div class="${isTadao ? "tadao-card" : "theory-card"}">
        <h3 style="margin-bottom:6px;font-size:15px;">${sec.heading}</h3>
        <div>${sec.content}</div>
        ${sec.table ? sec.table : ""}
        ${sec.example ? `<div class="example-box"><strong>Ví dụ:</strong> ${sec.example}</div>` : ""}
        ${sec.note ? `<div class="note-box">💡 <strong>Lưu ý:</strong> ${sec.note}</div>` : ""}
        ${sec.casio ? `<div class="casio-box">🧮 <strong>Casio:</strong> ${sec.casio}</div>` : ""}
      </div>`
    )
    .join("");

  renderMath(body);

  $("content-footer").innerHTML = `
    <button id="btn-finish-theory" class="btn-green full-width">
      Đã hiểu xong! (+${data.rewardXp || 20} XP, +${data.rewardCoin || 10} 🪙)
    </button>
  `;
  $("btn-finish-theory").onclick = async () => {
    await completeNode(node.id, data.rewardXp || 20, data.rewardCoin || 10);
    $("modal-content").classList.add("hidden");
  };
}

// ===== CHẾ ĐỘ BÀI TẬP THƯỜNG (TỪNG CÂU) =====
function startQuizView(node, data) {
  let idx = 0;
  let score = 0;
  const questions = data.questions || [];

  function diffBadgeHtml(diff) {
    if (!diff) return "";
    const map = {
      easy: ["Dễ", "diff-easy"],
      medium: ["Vừa", "diff-medium"],
      hard: ["Khó", "diff-hard"]
    };
    const [label, cls] = map[diff] || [diff, "diff-medium"];
    return `<span class="diff-badge ${cls}">${label}</span>`;
  }

  function renderQuestion() {
    const q = questions[idx];
    const body = $("content-body");
    const footer = $("content-footer");

    let html = `<div class="quiz-top-meta">
      <div class="quiz-progress">Câu ${idx + 1} / ${questions.length}</div>
      ${diffBadgeHtml(q.difficulty)}
    </div>`;
    html += `<div class="quiz-question">${q.prompt}</div>`;

    if (q.type === "mcq") {
      html += q.options
        .map((opt, i) => `<button class="option-btn" data-idx="${i}">${opt}</button>`)
        .join("");
    } else if (q.type === "true_false") {
      html += q.statements
        .map(
          (st, i) => `
        <div class="tf-row" data-st="${i}">
          <div>${st.text}</div>
          <div class="tf-actions">
            <button type="button" class="tf-btn" data-st="${i}" data-val="true">Đúng</button>
            <button type="button" class="tf-btn" data-st="${i}" data-val="false">Sai</button>
          </div>
        </div>`
        )
        .join("");
    } else if (q.type === "short_answer") {
      html += `<input type="text" id="short-ans-input" class="short-input" placeholder="Nhập kết quả (VD: 2 hoặc 1,5)..." autocomplete="off" />`;
    }

    html += `<div id="quiz-feedback"></div>`;
    body.innerHTML = html;
    renderMath(body);

    let selectedMcq = null;
    const tfPicked = {};

    body.querySelectorAll(".option-btn").forEach((btn) => {
      btn.onclick = () => {
        audio.playClick();
        body.querySelectorAll(".option-btn").forEach((b) => b.classList.remove("selected"));
        btn.classList.add("selected");
        selectedMcq = Number(btn.dataset.idx);
      };
    });

    body.querySelectorAll(".tf-btn").forEach((btn) => {
      btn.onclick = () => {
        audio.playClick();
        const stIdx = btn.dataset.st;
        body.querySelectorAll(`.tf-btn[data-st="${stIdx}"]`).forEach((b) => b.classList.remove("selected"));
        btn.classList.add("selected");
        tfPicked[stIdx] = btn.dataset.val === "true";
      };
    });

    footer.innerHTML = `<button id="btn-check-q" class="btn-primary full-width" style="margin-top:0">Kiểm tra đáp án</button>`;

    $("btn-check-q").onclick = () => {
      let isRight = false;

      if (q.type === "mcq") {
        if (selectedMcq === null) return showToast("Hãy chọn một đáp án!");
        isRight = selectedMcq === q.answer;
        body.querySelectorAll(".option-btn").forEach((b, i) => {
          b.disabled = true;
          if (i === q.answer) b.classList.add("correct");
          else if (i === selectedMcq) b.classList.add("wrong");
        });
      } else if (q.type === "true_false") {
        if (Object.keys(tfPicked).length < q.statements.length) {
          return showToast("Hãy chọn Đúng hoặc Sai cho tất cả các ý!");
        }
        let allOk = true;
        q.statements.forEach((st, i) => {
          const ok = tfPicked[i] === st.answer;
          if (!ok) allOk = false;
          body.querySelectorAll(`.tf-btn[data-st="${i}"]`).forEach((b) => {
            b.disabled = true;
            const bVal = b.dataset.val === "true";
            if (bVal === st.answer) b.classList.add("correct");
            else if (bVal === tfPicked[i]) b.classList.add("wrong");
          });
        });
        isRight = allOk;
      } else if (q.type === "short_answer") {
        const raw = $("short-ans-input").value;
        if (!raw.trim()) return showToast("Hãy nhập kết quả của bạn!");
        isRight = checkShortAnswer(raw, q.answer);
        $("short-ans-input").disabled = true;
      }

      if (isRight) {
        score++;
        audio.playCorrect();
      } else {
        audio.playWrong();
      }

      const fb = $("quiz-feedback");
      fb.className = "feedback-box " + (isRight ? "ok" : "fail");
      const ansHint =
        !isRight && q.type === "short_answer"
          ? `<br/><strong>Đáp án đúng:</strong> ${Array.isArray(q.answer) ? q.answer[0] : q.answer}`
          : "";
      fb.innerHTML = `<strong>${isRight ? "Chính xác!" : "Chưa đúng rồi!"}</strong>${ansHint}<br/>${q.explanation || ""}`;
      renderMath(fb);

      footer.innerHTML = `<button id="btn-next-q" class="btn-green full-width">${
        idx + 1 < questions.length ? "Câu tiếp theo →" : "Xem kết quả"
      }</button>`;

      $("btn-next-q").onclick = () => {
        audio.playClick();
        idx++;
        if (idx < questions.length) renderQuestion();
        else showQuizResult();
      };
    };
  }

  function showQuizResult() {
    const passRate = questions.length > 0 ? score / questions.length : 1;
    const passed = passRate >= 0.6;
    const body = $("content-body");
    const footer = $("content-footer");

    body.innerHTML = `
      <div class="center-box" style="padding:30px 10px;text-align:center;">
        <div style="font-size:56px;">${passed ? "🎉" : "💪"}</div>
        <h2>${passed ? "Vượt màn thành công!" : "Cần cố gắng thêm chút nữa!"}</h2>
        <p style="font-size:18px;font-weight:800;color:#2563eb;">Đúng ${score} / ${questions.length} câu</p>
        <p style="color:#64748b;">${
          passed
            ? "Bạn đã mở khóa chặng tiếp theo trên lộ trình!"
            : "Hãy đạt tối thiểu 60% số câu đúng để mở khóa ô tiếp theo nhé."
        }</p>
      </div>
    `;

    if (passed) {
      footer.innerHTML = `<button id="btn-claim-quiz" class="btn-green full-width">
        Nhận thưởng (+${data.rewardXp || 30} XP, +${data.rewardCoin || 20} 🪙)
      </button>`;
      $("btn-claim-quiz").onclick = async () => {
        await completeNode(node.id, data.rewardXp || 30, data.rewardCoin || 20);
        $("modal-content").classList.add("hidden");
      };
    } else {
      footer.innerHTML = `<button id="btn-retry-quiz" class="btn-primary full-width" style="margin-top:0">Làm lại ngay</button>`;
      $("btn-retry-quiz").onclick = () => startQuizView(node, data);
    }
  }

  renderQuestion();
}

// ===== CHẾ ĐỘ BỘ ĐỀ ÔN TẬP THÊM (5 ĐỀ BÀI / 10 ĐỀ CHƯƠNG - FORM 3-4-3) =====
function renderExamPackMenu(node, packData) {
  $("content-title").textContent = packData.title || node.title;
  const scores = state.profile.examScores || {};
  const body = $("content-body");

  const exams = packData.exams || [];
  const passedCount = exams.filter((ex) => (scores[ex.id] || 0) >= 6).length;

  let html = `
    <div class="exam-pack-intro">
      <strong>Cấu trúc chuẩn 3 – 4 – 3 (Thang 10 điểm):</strong><br/>
      • Phần I: 12 câu Trắc nghiệm (3,0 điểm)<br/>
      • Phần II: 4 câu Đúng/Sai (4,0 điểm — chấm lũy tiến 0,1 / 0,25 / 0,5 / 1,0)<br/>
      • Phần III: 6 câu Trả lời ngắn (3,0 điểm — chú ý kỹ yêu cầu làm tròn!)<br/>
      <strong>Tiến độ của bạn:</strong> ${passedCount} / ${exams.length} đề đạt (≥ 6,0 điểm)
    </div>
  `;

  html += exams
    .map((ex, i) => {
      const best = scores[ex.id];
      const hasDone = best !== undefined;
      const passed = hasDone && best >= 6;
      return `
      <div class="exam-card ${passed ? "passed" : ""}" data-exam-idx="${i}">
        <div>
          <div class="exam-card-title">${ex.title}</div>
          <div class="exam-card-sub">${ex.subtitle || "22 câu • Form 3 – 4 – 3"}</div>
        </div>
        <div class="exam-score-pill">${hasDone ? `${best.toFixed(2)} đ` : "Làm đề →"}</div>
      </div>`;
    })
    .join("");

  body.innerHTML = html;
  $("content-footer").innerHTML = `<button id="btn-close-pack" class="btn-outline full-width">Quay lại bản đồ</button>`;
  $("btn-close-pack").onclick = () => {
    audio.playClick();
    $("modal-content").classList.add("hidden");
  };

  body.querySelectorAll(".exam-card").forEach((card) => {
    card.onclick = async () => {
      audio.playClick();
      const exMeta = exams[Number(card.dataset.examIdx)];
      try {
        const res = await fetch(`${exMeta.file}?v=2`);
        if (!res.ok) throw new Error();
        const examData = await res.json();
        startExam343View(node, examData, packData);
      } catch {
        showToast("Không tải được file đề thi: " + exMeta.file);
      }
    };
  });
}

function startExam343View(packNode, examData, packData) {
  const questions = examData.questions || [];
  let idx = 0;
  let submitted = false;
  const userAnswers = {}; // key: idx -> number | {0:bool,...} | string
  let gradingResult = null;

  $("content-title").textContent = examData.title || "Đề thi Form 3 – 4 – 3";

  function isAnswered(qIdx) {
    const q = questions[qIdx];
    const ans = userAnswers[qIdx];
    if (q.type === "mcq") return ans !== undefined;
    if (q.type === "true_false") {
      return ans && Object.keys(ans).length === q.statements.length;
    }
    if (q.type === "short_answer") return typeof ans === "string" && ans.trim().length > 0;
    return false;
  }

  function gradeExam() {
    let p1 = 0;
    let p2 = 0;
    let p3 = 0;
    const details = [];

    questions.forEach((q, i) => {
      const ans = userAnswers[i];
      if (q.type === "mcq") {
        const ok = ans === q.answer;
        const pts = ok ? 0.25 : 0;
        p1 += pts;
        details.push({ pts, max: 0.25, status: ok ? "ok" : "fail" });
      } else if (q.type === "true_false") {
        let rightCount = 0;
        q.statements.forEach((st, si) => {
          if (ans && ans[si] === st.answer) rightCount++;
        });
        const table = [0, 0.1, 0.25, 0.5, 1.0];
        const pts = table[rightCount] || 0;
        p2 += pts;
        const status = rightCount === 4 ? "ok" : rightCount === 0 ? "fail" : "part";
        details.push({ pts, max: 1.0, rightCount, status });
      } else if (q.type === "short_answer") {
        const ok = checkShortAnswer(ans || "", q.answer);
        const pts = ok ? 0.5 : 0;
        p3 += pts;
        details.push({ pts, max: 0.5, status: ok ? "ok" : "fail" });
      }
    });

    const total = Math.round((p1 + p2 + p3) * 100) / 100;
    return {
      p1: Math.round(p1 * 100) / 100,
      p2: Math.round(p2 * 100) / 100,
      p3: Math.round(p3 * 100) / 100,
      total,
      details
    };
  }

  function partBannerText(q) {
    if (q.part === 1 || q.type === "mcq") return "PHẦN I: Trắc nghiệm 4 đáp án (0,25 đ/câu • Tối đa 3,0 đ)";
    if (q.part === 2 || q.type === "true_false") return "PHẦN II: Đúng / Sai 4 ý (0,1 – 0,25 – 0,5 – 1,0 đ • Tối đa 4,0 đ)";
    return "PHẦN III: Trả lời ngắn (0,5 đ/câu • Tối đa 3,0 đ)";
  }

  function renderExamQuestion() {
    const q = questions[idx];
    const body = $("content-body");
    const footer = $("content-footer");

    // Navigator 1..22
    const navHtml = `<div class="exam-nav">
      ${questions
        .map((_, i) => {
          let cls = "nav-dot";
          if (i === idx) cls += " current";
          else if (submitted) {
            const st = gradingResult.details[i].status;
            cls += st === "ok" ? " rev-ok" : st === "part" ? " rev-part" : " rev-fail";
          } else if (isAnswered(i)) {
            cls += " answered";
          }
          return `<button type="button" class="${cls}" data-jump="${i}">${i + 1}</button>`;
        })
        .join("")}
    </div>`;

    let html = navHtml;
    html += `<div class="exam-part-banner">${partBannerText(q)}</div>`;
    html += `<div class="quiz-question">Câu ${idx + 1}: ${q.prompt}</div>`;

    const curAns = userAnswers[idx];

    if (q.type === "mcq") {
      html += q.options
        .map((opt, i) => {
          let cls = "option-btn";
          if (!submitted) {
            if (curAns === i) cls += " selected";
          } else {
            if (i === q.answer) cls += " correct";
            else if (curAns === i) cls += " wrong";
          }
          return `<button class="${cls}" data-idx="${i}" ${submitted ? "disabled" : ""}>${opt}</button>`;
        })
        .join("");
    } else if (q.type === "true_false") {
      const picked = curAns || {};
      html += q.statements
        .map((st, si) => {
          const val = picked[si];
          const clsT = !submitted
            ? val === true ? "selected" : ""
            : st.answer === true ? "correct" : val === true ? "wrong" : "";
          const clsF = !submitted
            ? val === false ? "selected" : ""
            : st.answer === false ? "correct" : val === false ? "wrong" : "";
          return `
          <div class="tf-row">
            <div>${st.text}</div>
            <div class="tf-actions">
              <button type="button" class="tf-btn ${clsT}" data-st="${si}" data-val="true" ${submitted ? "disabled" : ""}>Đúng</button>
              <button type="button" class="tf-btn ${clsF}" data-st="${si}" data-val="false" ${submitted ? "disabled" : ""}>Sai</button>
            </div>
          </div>`;
        })
        .join("");
    } else if (q.type === "short_answer") {
      html += `<input type="text" id="exam-short-input" class="short-input"
        value="${(curAns || "").replace(/"/g, "&quot;")}"
        placeholder="Nhập số kết quả..." autocomplete="off" ${submitted ? "disabled" : ""} />`;
    }

    if (submitted) {
      const d = gradingResult.details[idx];
      const okClass = d.status === "ok" ? "ok" : "fail";
      const ansLine =
        q.type === "short_answer"
          ? `<br/><strong>Đáp án chuẩn:</strong> ${Array.isArray(q.answer) ? q.answer[0] : q.answer}`
          : "";
      html += `<div class="feedback-box ${okClass}">
        <strong>Điểm câu này: ${d.pts} / ${d.max} đ</strong>${ansLine}<br/>
        ${q.explanation || ""}
      </div>`;
    }

    body.innerHTML = html;
    renderMath(body);

    // Gắn sự kiện Navigator
    body.querySelectorAll(".nav-dot").forEach((b) => {
      b.onclick = () => {
        audio.playClick();
        idx = Number(b.dataset.jump);
        renderExamQuestion();
      };
    });

    if (!submitted) {
      body.querySelectorAll(".option-btn").forEach((btn) => {
        btn.onclick = () => {
          audio.playClick();
          userAnswers[idx] = Number(btn.dataset.idx);
          renderExamQuestion();
        };
      });

      body.querySelectorAll(".tf-btn").forEach((btn) => {
        btn.onclick = () => {
          audio.playClick();
          if (!userAnswers[idx]) userAnswers[idx] = {};
          userAnswers[idx][Number(btn.dataset.st)] = btn.dataset.val === "true";
          renderExamQuestion();
        };
      });

      const shortEl = $("exam-short-input");
      if (shortEl) {
        shortEl.oninput = (e) => {
          userAnswers[idx] = e.target.value;
          const dot = body.querySelector(`.nav-dot[data-jump="${idx}"]`);
          if (dot && e.target.value.trim()) dot.classList.add("answered");
        };
      }

      const answeredCount = questions.filter((_, i) => isAnswered(i)).length;
      footer.innerHTML = `
        <div class="exam-footer-row">
          <button id="btn-ex-prev" class="btn-outline" ${idx === 0 ? "disabled" : ""}>← Trước</button>
          <button id="btn-ex-next" class="btn-outline" ${idx === questions.length - 1 ? "disabled" : ""}>Sau →</button>
          <button id="btn-ex-submit" class="btn-green">Nộp (${answeredCount}/${questions.length})</button>
        </div>
      `;

      $("btn-ex-prev").onclick = () => {
        if (idx > 0) {
          audio.playClick();
          idx--;
          renderExamQuestion();
        }
      };
      $("btn-ex-next").onclick = () => {
        if (idx < questions.length - 1) {
          audio.playClick();
          idx++;
          renderExamQuestion();
        }
      };
      $("btn-ex-submit").onclick = async () => {
        const missing = questions.length - questions.filter((_, i) => isAnswered(i)).length;
        if (missing > 0 && !confirm(`Bạn còn ${missing} câu chưa điền đủ. Vẫn nộp bài chứ?`)) {
          return;
        }
        submitted = true;
        gradingResult = gradeExam();
        await saveExamOutcome(packNode, examData, gradingResult);
        renderExamSummary();
      };
    } else {
      footer.innerHTML = `
        <div class="exam-footer-row">
          <button id="btn-ex-prev" class="btn-outline" ${idx === 0 ? "disabled" : ""}>← Trước</button>
          <button id="btn-ex-summary" class="btn-primary" style="margin-top:0">Bảng điểm</button>
          <button id="btn-ex-next" class="btn-outline" ${idx === questions.length - 1 ? "disabled" : ""}>Sau →</button>
        </div>
      `;
      $("btn-ex-prev").onclick = () => {
        if (idx > 0) {
          audio.playClick();
          idx--;
          renderExamQuestion();
        }
      };
      $("btn-ex-next").onclick = () => {
        if (idx < questions.length - 1) {
          audio.playClick();
          idx++;
          renderExamQuestion();
        }
      };
      $("btn-ex-summary").onclick = () => {
        audio.playClick();
        renderExamSummary();
      };
    }
  }

  function renderExamSummary() {
    const r = gradingResult;
    const passed = r.total >= 6.0;
    const body = $("content-body");
    const footer = $("content-footer");

    body.innerHTML = `
      <div style="text-align:center;padding:12px 4px;">
        <div style="font-size:48px;">${passed ? "🏆" : "📝"}</div>
        <h2 style="margin-top:4px;">${passed ? "Đạt yêu cầu!" : "Chưa đạt (cần ≥ 6,0 đ)"}</h2>
        <div style="font-size:34px;font-weight:900;color:${passed ? "#16a34a" : "#dc2626"};margin:6px 0;">
          ${r.total.toFixed(2)} / 10,00
        </div>
        <div class="score-summary-grid">
          <div class="score-box"><strong>${r.p1.toFixed(2)}/3</strong><span>Phần I (TN)</span></div>
          <div class="score-box"><strong>${r.p2.toFixed(2)}/4</strong><span>Phần II (Đ/S)</span></div>
          <div class="score-box"><strong>${r.p3.toFixed(2)}/3</strong><span>Phần III (TLN)</span></div>
        </div>
        <p style="font-size:13px;color:#64748b;">
          Bấm <strong>Xem giải chi tiết</strong> để kiểm tra lại đáp án, bẫy làm tròn và lời giải của từng câu trong đề.
        </p>
      </div>
    `;

    footer.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button id="btn-review-detail" class="btn-primary" style="margin-top:0">Xem giải chi tiết</button>
        <button id="btn-back-pack" class="btn-green">${packData ? "Danh sách 5 đề" : "Hoàn tất"}</button>
      </div>
    `;

    $("btn-review-detail").onclick = () => {
      audio.playClick();
      idx = 0;
      renderExamQuestion();
    };
    $("btn-back-pack").onclick = () => {
      audio.playClick();
      if (packData) renderExamPackMenu(packNode, packData);
      else $("modal-content").classList.add("hidden");
    };
  }

  renderExamQuestion();
}

async function saveExamOutcome(packNode, examData, result) {
  const p = state.profile;
  if (!p.examScores) p.examScores = {};
  const examId = examData.id || packNode.id;
  const prevBest = p.examScores[examId] ?? -1;
  const isNewBest = result.total > prevBest;
  if (isNewBest) p.examScores[examId] = result.total;

  const passed = result.total >= 6.0;
  let addXp = passed ? (examData.rewardXp || 60) : 15;
  let addCoin = passed ? (examData.rewardCoin || 45) : 5;

  if (prevBest >= 6.0) {
    addXp = Math.round(addXp * 0.35);
    addCoin = Math.round(addCoin * 0.35);
  }

  if (passed && !isCompleted(packNode.id)) {
    p.completedNodes = [...(p.completedNodes || []), packNode.id];
  }

  p.xp += addXp;
  p.level = Math.floor(p.xp / 100) + 1;
  p.coin += addCoin;

  const today = todayStr();
  if (p.lastStudyDate !== today) {
    p.streak = p.lastStudyDate === yesterdayStr() ? p.streak + 1 : 1;
    p.lastStudyDate = today;
  }

  if (passed) audio.playWin();
  else audio.playWrong();

  renderHUD();
  renderMap();
  showToast(`Đạt ${result.total.toFixed(2)} đ • +${addXp} XP • +${addCoin} Coin`);

  await updateDoc(doc(db, "users", state.uid), {
    xp: p.xp,
    level: p.level,
    coin: p.coin,
    streak: p.streak,
    lastStudyDate: p.lastStudyDate,
    completedNodes: p.completedNodes,
    examScores: p.examScores
  });
}

// ===== LƯU TIẾN ĐỘ BÀI HỌC THƯỜNG =====
async function completeNode(nodeId, addXp, addCoin) {
  audio.playWin();
  const p = state.profile;
  const alreadyDone = isCompleted(nodeId);

  if (!alreadyDone) {
    p.completedNodes = [...(p.completedNodes || []), nodeId];
  } else {
    addXp = Math.max(5, Math.round(addXp * 0.3));
    addCoin = Math.max(2, Math.round(addCoin * 0.3));
  }

  p.xp += addXp;
  p.level = Math.floor(p.xp / 100) + 1;
  p.coin += addCoin;

  const today = todayStr();
  if (p.lastStudyDate !== today) {
    p.streak = p.lastStudyDate === yesterdayStr() ? p.streak + 1 : 1;
    p.lastStudyDate = today;
  }

  renderHUD();
  renderMap();
  showToast(`+${addXp} XP • +${addCoin} Coin!`);

  await updateDoc(doc(db, "users", state.uid), {
    xp: p.xp,
    level: p.level,
    coin: p.coin,
    streak: p.streak,
    lastStudyDate: p.lastStudyDate,
    completedNodes: p.completedNodes
  });
}

initUI();
