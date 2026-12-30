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
import {
  SKINS,
  STANDARD_SKIN_IDS,
  EVENT_SKIN_IDS,
  ALL_SKIN_IDS,
  CHRISTMAS_BANNER_END_MS,
  isChristmasBannerActive,
  renderChibiSVG
} from "./skins.js";

// ===== CẤU HÌNH SHOP THƯỜNG & VÒNG QUAY =====
const NORMAL_SHOP_ITEMS = [
  {
    id: "streak_shield",
    icon: "🛡️",
    name: "Khiên giữ chuỗi",
    desc: "Tự động bảo vệ chuỗi ngày học (Streak) nếu bạn lỡ quên học 1 ngày. Tối đa mang 3 khiên.",
    price: 40,
    maxOwned: 3
  },
  {
    id: "xp_boost",
    icon: "⚡",
    name: "Bình x2 Kinh nghiệm",
    desc: "Nhân đôi (x2) toàn bộ XP nhận được trong 5 lượt học hoặc làm bài tiếp theo (cộng dồn lượt).",
    price: 30
  },
  {
    id: "hint_charm",
    icon: "🔮",
    name: "Bùa Gợi ý 50/50",
    desc: "Dùng ngay trong bài tập thường để loại 2 đáp án sai (TN) hoặc hé lộ gợi ý (Đ/S, TLN).",
    price: 25
  },
  {
    id: "gender_swap",
    icon: "🎭",
    name: "Thẻ Đổi Giới Tính",
    desc: "Chuyển đổi nhân vật Nam ↔ Nữ ngay lập tức. Toàn bộ trang phục trong Tủ đồ tự đổi theo giới tính mới!",
    price: 50
  }
];

const GACHA_COST_1 = 20;
const GACHA_COST_10 = 200;
const GACHA_PITY_MAX = 80;
const DUPE_DUST_REWARD = 40;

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
  isDashing: false,
  shopTab: "normal",
  wardrobePreviewSkin: "default",
  countdownTimer: null
};

const $ = (id) => document.getElementById(id);

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function formatCoin(n) {
  const val = round2(n || 0);
  if (Number.isInteger(val)) return String(val);
  return String(val).replace(".", ",");
}

function showScreen(id) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  $(id).classList.add("active");
  $("app").classList.toggle("on-map", id === "screen-map");
  const showDock = id === "screen-home" || id === "screen-map";
  $("corner-dock").classList.toggle("hidden", !showDock || !state.profile);
}

function showToast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => t.classList.add("hidden"), 2700);
}

function convertDisplayMathToWrappingBlocks(rootEl) {
  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  let node;
  while ((node = walker.nextNode())) {
    if (node.nodeValue && node.nodeValue.includes("$$")) {
      textNodes.push(node);
    }
  }
  textNodes.forEach((tn) => {
    const parts = tn.nodeValue.split(/(\$\$[\s\S]+?\$\$)/g);
    if (parts.length <= 1) return;
    const frag = document.createDocumentFragment();
    parts.forEach((part) => {
      if (part.startsWith("$$") && part.endsWith("$$") && part.length > 4) {
        const inner = part.slice(2, -2).trim();
        const div = document.createElement("div");
        div.className = "math-block";
        div.textContent = `$\\displaystyle ${inner}$`;
        frag.appendChild(div);
      } else if (part) {
        frag.appendChild(document.createTextNode(part));
      }
    });
    tn.parentNode.replaceChild(frag, tn);
  });
}

function chunkKatexByLogicalUnits(katexEl) {
  const khtml = katexEl.querySelector(".katex-html");
  if (!khtml || khtml.dataset.chunked === "1") return [];
  khtml.dataset.chunked = "1";

  const children = Array.from(khtml.children);
  if (children.length === 0) return [];

  const fullText = khtml.textContent || "";
  const openBraces = (fullText.match(/\{/g) || []).length;
  const closeBraces = (fullText.match(/\}/g) || []).length;
  const trackBraces = openBraces === closeBraces && openBraces > 0;

  const chunks = [];
  let cur = [];
  let depth = 0;

  const flush = () => {
    if (cur.length === 0) return;
    const span = document.createElement("span");
    span.className = "math-chunk";
    cur.forEach((n) => span.appendChild(n));
    chunks.push(span);
    cur = [];
  };

  children.forEach((node, i) => {
    const isLast = i === children.length - 1;
    const isWideSpace =
      node.classList.contains("mspace") &&
      /[\d.]+em/.test(node.style.marginRight || "") &&
      parseFloat(node.style.marginRight) >= 0.7;

    if (isWideSpace && depth === 0 && cur.length > 0) {
      flush();
      chunks.push(node);
      return;
    }

    cur.push(node);

    const txt = node.textContent || "";
    for (const ch of txt) {
      if (ch === "(" || ch === "[" || (trackBraces && ch === "{")) depth++;
      else if (ch === ")" || ch === "]" || (trackBraces && ch === "}")) depth = Math.max(0, depth - 1);
    }

    if (depth === 0 && !isLast) {
      const lastEl = node.lastElementChild;
      const isBreakPunct = lastEl && lastEl.classList.contains("mpunct") && /^[,;]$/.test(lastEl.textContent.trim());
      const isBreakArrow = lastEl && lastEl.classList.contains("mrel") && /[⇒⇔⇐]/.test(lastEl.textContent);
      if (isBreakPunct || isBreakArrow) {
        flush();
      }
    }
  });
  flush();

  khtml.innerHTML = "";
  chunks.forEach((ch, idx) => {
    khtml.appendChild(ch);
    if (idx < chunks.length - 1 && ch.classList.contains("math-chunk")) {
      khtml.appendChild(document.createTextNode(" "));
    }
  });

  return Array.from(khtml.querySelectorAll(":scope > .math-chunk"));
}

function makeExtPunct(text) {
  const s = document.createElement("span");
  s.className = "math-ext-punct";
  s.textContent = text;
  return s;
}

function enhanceMathWrapping(rootEl) {
  const katexList = Array.from(rootEl.querySelectorAll(".katex"));

  katexList.forEach((katexEl) => {
    const isDisplay = !!katexEl.closest(".math-block, .katex-display");
    const host =
      katexEl.closest(".theory-card, .tadao-card, .example-box, .note-box, .option-btn, .tf-row, .feedback-box, .quiz-question, .content-body") ||
      rootEl;
    const maxW = Math.max(200, (host.clientWidth || 320) - 28);

    // 1. Gom các phần tử KaTeX thành từng cụm logic (không cắt giữa x = x0 hay trong (x0; y0))
    const chunks = chunkKatexByLogicalUnits(katexEl);
    const naturalW = katexEl.getBoundingClientRect().width;

    if (isDisplay) {
      katexEl.classList.add("katex-chunked");
      chunks.forEach((ch) => {
        if (ch.getBoundingClientRect().width > maxW) ch.classList.add("chunk-wide");
      });
      return;
    }

    // 2. Xét dấu ngoặc mở ngay trước và dấu ngoặc đóng / dấu câu ngay sau công thức inline
    const prev = katexEl.previousSibling;
    const next = katexEl.nextSibling;

    let openText = "";
    let closeText = "";

    if (prev && prev.nodeType === Node.TEXT_NODE) {
      const mOpen = prev.nodeValue.match(/([(\[“"])$/);
      if (mOpen) openText = mOpen[1];
    }
    if (next && next.nodeType === Node.TEXT_NODE) {
      const mClose = next.nodeValue.match(/^([)\]}”".,;:!?]+)/);
      if (mClose) closeText = mClose[1];
    }

    const isWrappedInParens = openText === "(" && closeText.startsWith(")");
    const fitsSingleLine = naturalW <= maxW;

    // 3. Nếu nằm trong ngoặc (...) và vừa 1 dòng, HOẶC chỉ có 1 cụm duy nhất -> giữ nguyên 1 khối liền
    if ((isWrappedInParens && fitsSingleLine) || (chunks.length <= 1 && fitsSingleLine)) {
      if (openText || closeText) {
        const wrap = document.createElement("span");
        wrap.className = "math-nowrap";
        if (openText) prev.nodeValue = prev.nodeValue.slice(0, -openText.length);
        if (closeText) next.nodeValue = next.nodeValue.slice(closeText.length);
        katexEl.parentNode.insertBefore(wrap, katexEl);
        if (openText) wrap.appendChild(document.createTextNode(openText));
        wrap.appendChild(katexEl);
        if (closeText) wrap.appendChild(document.createTextNode(closeText));
      }
      return;
    }

    // 4. Công thức có nhiều cụm (VD: x = x0, y = y0 hoặc chuỗi A ⇔ B ⇔ C) -> chỉ ngắt dòng GIỮA các cụm
    katexEl.classList.add("katex-chunked");

    if (openText && chunks.length > 0) {
      prev.nodeValue = prev.nodeValue.slice(0, -openText.length);
      chunks[0].insertBefore(makeExtPunct(openText), chunks[0].firstChild);
    }
    if (closeText && chunks.length > 0) {
      next.nodeValue = next.nodeValue.slice(closeText.length);
      chunks[chunks.length - 1].appendChild(makeExtPunct(closeText));
    }

    // Nếu 1 cụm đơn lẻ vẫn quá rộng so với màn hình thì mới cho phép tách nhỏ cụm đó
    chunks.forEach((ch) => {
      if (ch.getBoundingClientRect().width > maxW) ch.classList.add("chunk-wide");
    });
  });

  // 5. Gộp cụm ngoặc ngắn có xen chữ + công thức (VD: "(≤ hoặc ≥)", "(kể cả 0)") để xuống dòng chung 1 cụm
  const containers = [rootEl, ...rootEl.querySelectorAll(".theory-card, .tadao-card, .example-box, .note-box, .feedback-box, .quiz-question, .tf-row")];
  containers.forEach((box) => {
    const wraps = Array.from(box.querySelectorAll(":scope > .math-nowrap, :scope > div > .math-nowrap"));
    wraps.forEach((startEl) => {
      if (!startEl.isConnected) return;
      const startTxt = startEl.textContent || "";
      if (!startTxt.startsWith("(") || startTxt.includes(")")) return;

      const collected = [startEl];
      let totalLen = startTxt.length;
      let cur = startEl.nextSibling;
      let foundEnd = false;

      while (cur && collected.length < 5 && totalLen <= 24) {
        if (cur.nodeType === Node.ELEMENT_NODE && cur.tagName === "BR") break;
        const t = cur.textContent || "";
        collected.push(cur);
        totalLen += t.length;
        if (t.includes(")")) {
          foundEnd = true;
          break;
        }
        cur = cur.nextSibling;
      }

      if (foundEnd && totalLen <= 24 && collected.length > 1) {
        const group = document.createElement("span");
        group.className = "math-nowrap";
        startEl.parentNode.insertBefore(group, startEl);
        collected.forEach((n) => group.appendChild(n));
      }
    });
  });
}

function renderMath(el) {
  if (window.renderMathInElement) {
    convertDisplayMathToWrappingBlocks(el);
    window.renderMathInElement(el, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "$", right: "$", display: false }
      ],
      throwOnError: false
    });
    enhanceMathWrapping(el);
  }
}

function todayStr() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function daysBetweenDates(oldDateStr, newDateStr) {
  if (!oldDateStr || !newDateStr) return null;
  const a = new Date(oldDateStr + "T00:00:00");
  const b = new Date(newDateStr + "T00:00:00");
  return Math.round((b - a) / 86400000);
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

function ensureProfileDefaults(raw, fallbackName = "Học sinh") {
  const p = raw || {};
  return {
    name: p.name || fallbackName,
    gender: p.gender === "female" ? "female" : "male",
    level: Number(p.level) || 1,
    xp: Number(p.xp) || 0,
    coin: round2(p.coin ?? 50),
    dust: Number(p.dust) || 0,
    shields: Math.min(3, Math.max(0, Number(p.shields) || 0)),
    xpBoostTurns: Math.max(0, Number(p.xpBoostTurns) || 0),
    hintCharms: Math.max(0, Number(p.hintCharms) || 0),
    streak: Number(p.streak) || 0,
    lastStudyDate: p.lastStudyDate || null,
    lastClass: p.lastClass || null,
    currentNode: p.currentNode || null,
    settings: p.settings || { bgmVolume: 7, sfxVolume: 8 },
    completedNodes: Array.isArray(p.completedNodes) ? p.completedNodes : [],
    examScores: p.examScores && typeof p.examScores === "object" ? p.examScores : {},
    questionCoinEarned:
      p.questionCoinEarned && typeof p.questionCoinEarned === "object" ? p.questionCoinEarned : {},
    ownedSkins: Array.isArray(p.ownedSkins) && p.ownedSkins.length > 0 ? Array.from(new Set(["default", ...p.ownedSkins])) : ["default"],
    equippedSkin: p.equippedSkin && SKINS[p.equippedSkin] ? p.equippedSkin : "default",
    gachaPity: Math.min(GACHA_PITY_MAX - 1, Math.max(0, Number(p.gachaPity) || 0))
  };
}

// ===== KHỞI TẠO SỰ KIỆN GIAO DIỆN =====
function initUI() {
  $("preview-male").innerHTML = renderChibiSVG("male", "default", "full");
  $("preview-female").innerHTML = renderChibiSVG("female", "default", "full");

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

  // Góc phải dưới cài đặt: Shop & Tủ đồ
  $("btn-open-shop").onclick = () => {
    audio.playClick();
    openShopModal("normal");
  };
  $("btn-open-wardrobe").onclick = () => {
    audio.playClick();
    openWardrobeModal();
  };

  document.querySelectorAll(".shop-tab").forEach((tabBtn) => {
    tabBtn.onclick = () => {
      audio.playClick();
      state.shopTab = tabBtn.dataset.tab;
      document.querySelectorAll(".shop-tab").forEach((b) => b.classList.toggle("active", b === tabBtn));
      renderShopTab();
    };
  });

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
      const target = btn.dataset.close;
      $(target).classList.add("hidden");
      if (target === "modal-shop") stopBannerCountdown();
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
      const newProfile = ensureProfileDefaults({ name, gender: state.selectedGender }, name);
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
    $("corner-dock").classList.add("hidden");
    showScreen("screen-auth");
    return;
  }

  state.uid = user.uid;
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);

  if (snap.exists()) {
    state.profile = ensureProfileDefaults(snap.data(), user.email.split("@")[0]);
  } else {
    state.profile = ensureProfileDefaults({}, user.email.split("@")[0]);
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
  state.profile.settings = { bgmVolume: audio.bgmLevel, sfxVolume: audio.sfxLevel };
  clearTimeout(saveSettingsTimer);
  saveSettingsTimer = setTimeout(() => {
    updateDoc(doc(db, "users", state.uid), { settings: state.profile.settings });
  }, 400);
}

function renderHUD() {
  const p = state.profile;
  if (!p) return;
  $("hud-avatar").innerHTML = renderChibiSVG(p.gender, p.equippedSkin, "avatar");
  $("hud-name").textContent = p.name;
  $("hud-lv").textContent = `LV ${p.level}`;
  $("hud-xp-fill").style.width = `${p.xp % 100}%`;
  $("hud-coin").textContent = formatCoin(p.coin);
  $("hud-streak").textContent = p.streak;
  $("hud-shield").textContent = `${p.shields}/3`;

  const buffEl = $("hud-xp-buff");
  if (p.xpBoostTurns > 0) {
    buffEl.textContent = `x2 XP (${p.xpBoostTurns})`;
    buffEl.classList.remove("hidden");
  } else {
    buffEl.classList.add("hidden");
  }

  $("shop-event-dot").classList.toggle("hidden", !isChristmasBannerActive());
}

function renderHome() {
  const p = state.profile;
  if (!p) return;
  $("home-character").innerHTML = renderChibiSVG(p.gender, p.equippedSkin, "full");
  $("home-greeting").textContent = p.lastClass
    ? `Chào ${p.name}! Tiếp tục chinh phục Lớp ${p.lastClass} nhé!`
    : `Chào ${p.name}! Chọn một lớp để bắt đầu hành trình!`;

  document.querySelectorAll(".class-card").forEach((card) => {
    const g = Number(card.dataset.grade);
    card.classList.toggle("glow-active", p.lastClass === g);
  });
}

// ===== CẬP NHẬT STREAK (CÓ TỰ DÙNG KHIÊN GIỮ CHUỖI) & LƯU HỒ SƠ =====
function applyStudyStreak(p) {
  const today = todayStr();
  let shieldMsg = null;
  if (p.lastStudyDate === today) return shieldMsg;

  const diff = daysBetweenDates(p.lastStudyDate, today);
  if (diff === 1) {
    p.streak += 1;
  } else if (diff && diff > 1 && p.streak > 0) {
    const missedDays = diff - 1;
    if (p.shields >= missedDays) {
      p.shields -= missedDays;
      p.streak += 1;
      shieldMsg = `🛡️ Đã dùng ${missedDays} khiên giữ chuỗi để bảo vệ Streak ${p.streak} ngày!`;
    } else {
      p.streak = 1;
    }
  } else {
    p.streak = 1;
  }
  p.lastStudyDate = today;
  return shieldMsg;
}

function applyXpWithBuff(p, baseXp) {
  let finalXp = baseXp;
  let usedBuff = false;
  if (baseXp > 0 && p.xpBoostTurns > 0) {
    finalXp = baseXp * 2;
    p.xpBoostTurns -= 1;
    usedBuff = true;
  }
  p.xp += finalXp;
  p.level = Math.floor(p.xp / 100) + 1;
  return { finalXp, usedBuff };
}

async function syncProfileToFirebase(fields) {
  if (!state.uid) return;
  await updateDoc(doc(db, "users", state.uid), fields);
}

// ===== SHOP (3 PHẦN: VẬT PHẨM • VÒNG QUAY PITY 80 • SHOP BỤI) =====
function openShopModal(defaultTab = "normal") {
  state.shopTab = defaultTab;
  document.querySelectorAll(".shop-tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === defaultTab));
  updateShopHeaderBalances();
  $("modal-shop").classList.remove("hidden");
  renderShopTab();
}

function updateShopHeaderBalances() {
  if (!state.profile) return;
  $("shop-coin").textContent = formatCoin(state.profile.coin);
  $("shop-dust").textContent = state.profile.dust;
}

function stopBannerCountdown() {
  if (state.countdownTimer) {
    clearInterval(state.countdownTimer);
    state.countdownTimer = null;
  }
}

function formatRemainingTime(endMs) {
  const diff = Math.max(0, endMs - Date.now());
  if (diff <= 0) return "Đã kết thúc";
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  const pad = (x) => String(x).padStart(2, "0");
  return `Còn ${d} ngày ${pad(h)}:${pad(m)}:${pad(s)}`;
}

// Tỷ lệ ẩn (không lộ cho người chơi):
// - 20 lượt đầu (1..20): giảm dần đều từ 10% xuống 1%
// - Lượt 21..70: 1%
// - 10 lượt cuối (71..79): 10%
// - Lượt 80: 100% chắc chắn ra Skin
function getSecretPullChance(currentPity) {
  const nextPull = currentPity + 1;
  if (nextPull >= GACHA_PITY_MAX) return 1.0;
  if (nextPull <= 20) {
    return 0.10 - ((nextPull - 1) / 19) * 0.09;
  }
  if (nextPull >= 71) return 0.10;
  return 0.01;
}

function renderShopTab() {
  stopBannerCountdown();
  updateShopHeaderBalances();
  const body = $("shop-body");
  const p = state.profile;

  if (state.shopTab === "normal") {
    body.innerHTML = NORMAL_SHOP_ITEMS.map((item) => {
      let ownedText = "";
      let disabled = false;
      let btnLabel = `${item.price} 🪙`;

      if (item.id === "streak_shield") {
        ownedText = `Đang sở hữu: ${p.shields} / ${item.maxOwned} khiên`;
        if (p.shields >= item.maxOwned) {
          disabled = true;
          btnLabel = "Đã đầy (3/3)";
        }
      } else if (item.id === "xp_boost") {
        ownedText = `Còn lại: ${p.xpBoostTurns} lượt x2 XP`;
      } else if (item.id === "hint_charm") {
        ownedText = `Đang có: ${p.hintCharms} bùa`;
      } else if (item.id === "gender_swap") {
        ownedText = `Hiện tại: Nhân vật ${p.gender === "male" ? "Nam" : "Nữ"}`;
      }

      return `
        <div class="shop-item-card">
          <div class="shop-item-icon">${item.icon}</div>
          <div class="shop-item-info">
            <div class="shop-item-title">${item.name}</div>
            <div class="shop-item-desc">${item.desc}</div>
            <div class="shop-item-owned">${ownedText}</div>
          </div>
          <button class="btn-buy" data-buy-item="${item.id}" ${disabled ? "disabled" : ""}>${btnLabel}</button>
        </div>
      `;
    }).join("");

    body.querySelectorAll("[data-buy-item]").forEach((btn) => {
      btn.onclick = () => buyNormalItem(btn.dataset.buyItem);
    });
    return;
  }

  if (state.shopTab === "gacha") {
    const active = isChristmasBannerActive();
    const ownedXmas = p.ownedSkins.includes("christmas");
    const pityPct = Math.min(100, (p.gachaPity / GACHA_PITY_MAX) * 100);

    body.innerHTML = `
      <div class="gacha-banner ${active ? "" : "expired"}">
        <div class="gacha-badge-row">
          <span class="gacha-pill">${active ? "🎄 SỰ KIỆN ĐANG MỞ" : "⏳ ĐÃ KẾT THÚC"}</span>
          <span class="gacha-countdown" id="gacha-timer">${
            active ? formatRemainingTime(CHRISTMAS_BANNER_END_MS) : "Đã chuyển vào Shop Bụi"
          }</span>
        </div>
        <div class="gacha-hero-row">
          <div class="gacha-chibi-box">${renderChibiSVG(p.gender, "christmas", "full")}</div>
          <div>
            <div class="gacha-title">Giáng Sinh Len Đỏ Trắng</div>
            <div class="gacha-sub">
              ${
                active
                  ? "Nón Noel & áo len đỏ trắng ấm áp (thiết kế riêng Nam/Nữ). Hết hạn trước <strong>00:00 ngày 20/01/2027</strong>, sau đó chuyển vào Shop Bụi (160 ✨)."
                  : "Vòng quay Giáng Sinh đã khép lại. Bạn có thể sang tab <strong>Shop Bụi</strong> để đổi bộ này với giá 160 ✨!"
              }
            </div>
            <div style="margin-top:6px;font-size:11.5px;font-weight:800;color:#fef08a;">
              ${ownedXmas ? "✓ Bạn đã sở hữu bộ Giáng Sinh!" : "★ Chưa sở hữu"}
            </div>
          </div>
        </div>
      </div>

      <div class="pity-card">
        <div class="pity-top">
          <span>🎯 Tiến độ Pity bảo hiểm</span>
          <span>${p.gachaPity} / ${GACHA_PITY_MAX}</span>
        </div>
        <div class="pity-bar"><div class="pity-fill" style="width:${pityPct}%"></div></div>
        <div class="pity-rate-hint">
          Tỷ lệ cơ bản: <strong>1%</strong> • Tối đa <strong>80 lượt</strong> chắc chắn sở hữu Skin ✨
        </div>
      </div>

      <div class="gacha-actions">
        <button class="btn-pull btn-pull-1" id="btn-pull-1" ${active ? "" : "disabled"}>
          <span>Quay 1 lần</span>
          <small>${GACHA_COST_1} 🪙</small>
        </button>
        <button class="btn-pull btn-pull-10" id="btn-pull-10" ${active ? "" : "disabled"}>
          <span>Quay 10 lần</span>
          <small>${GACHA_COST_10} 🪙</small>
        </button>
      </div>

      <div class="rate-table-box">
        <strong>📜 Thể Lệ Vòng Quay:</strong><br/>
        • <strong>Tỷ lệ ra Skin:</strong> <strong>1%</strong> mỗi lượt quay.<br/>
        • <strong>Bảo hiểm Pity:</strong> Trong <strong>80 lượt</strong> chắc chắn sở hữu 1 trang phục (sau khi ra Skin, mốc bảo hiểm đặt lại về 0).<br/>
        • <strong>Cơ chế 50/50:</strong> 50% ra Skin Giáng Sinh / 50% ra 1 trong 5 Skin lệch chưa sở hữu (nếu trùng hoặc đã full 5 skin lệch → nhận <strong>40 ✨ Bụi ánh sáng</strong>).<br/>
        • Mỗi lượt không ra Skin nhận ngay <strong>+1 ✨ Bụi ánh sáng</strong>.
      </div>
    `;

    if (active) {
      state.countdownTimer = setInterval(() => {
        const el = $("gacha-timer");
        if (!el) return stopBannerCountdown();
        if (!isChristmasBannerActive()) {
          stopBannerCountdown();
          renderShopTab();
        } else {
          el.textContent = formatRemainingTime(CHRISTMAS_BANNER_END_MS);
        }
      }, 1000);

      $("btn-pull-1").onclick = () => performGachaPull(1);
      $("btn-pull-10").onclick = () => performGachaPull(10);
    }
    return;
  }

  // Tab 3: Shop Bụi ánh sáng
  const renderDustCard = (skinId, isPastEvent = false) => {
    const sk = SKINS[skinId];
    const owned = p.ownedSkins.includes(skinId);
    const activeEventNow = isPastEvent && skinId === "christmas" && isChristmasBannerActive();
    let btnHtml = "";
    if (owned) {
      btnHtml = `<button class="btn-buy btn-buy-owned full-width" disabled>Đã sở hữu ✓</button>`;
    } else if (activeEventNow) {
      btnHtml = `<button class="btn-buy full-width" disabled style="background:#94a3b8;box-shadow:none;">Mở sau 20/01/2027</button>`;
    } else {
      btnHtml = `<button class="btn-buy btn-buy-dust full-width" data-buy-dust="${skinId}">Đổi ${sk.dustCost} ✨</button>`;
    }

    return `
      <div class="skin-card ${owned ? "equipped" : ""}">
        ${renderChibiSVG(p.gender, skinId, "full")}
        <span class="skin-rarity ${isPastEvent ? "event" : ""}">${isPastEvent ? "Sự kiện (160 ✨)" : "Skin lệch (80 ✨)"}</span>
        <div class="skin-card-name">${sk.name}</div>
        ${btnHtml}
      </div>
    `;
  };

  body.innerHTML = `
    <div class="exam-pack-intro" style="background:#faf5ff;border-color:#d8b4fe;color:#581c87;">
      <strong>✨ Bụi ánh sáng hiện có: ${p.dust} ✨</strong><br/>
      Dùng Bụi ánh sáng để đổi trực tiếp 5 Skin lệch (<strong>80 ✨</strong>/bộ) hoặc Skin sự kiện đã kết thúc vòng quay (<strong>160 ✨</strong>/bộ).
    </div>

    <div class="section-heading">🌟 5 Skin Lệch (80 ✨ / bộ)</div>
    <div class="skin-grid">
      ${STANDARD_SKIN_IDS.map((id) => renderDustCard(id, false)).join("")}
    </div>

    <div class="section-heading">❄️ Skin Sự Kiện Trước Đó (160 ✨ / bộ)</div>
    <div class="skin-grid">
      ${EVENT_SKIN_IDS.map((id) => renderDustCard(id, true)).join("")}
    </div>
  `;

  body.querySelectorAll("[data-buy-dust]").forEach((btn) => {
    btn.onclick = () => buySkinWithDust(btn.dataset.buyDust);
  });
}

async function buyNormalItem(itemId) {
  const item = NORMAL_SHOP_ITEMS.find((x) => x.id === itemId);
  const p = state.profile;
  if (!item || !p) return;

  if (itemId === "streak_shield" && p.shields >= item.maxOwned) {
    audio.playWrong();
    return showToast("Bạn đã mang đủ tối đa 3 khiên giữ chuỗi!");
  }
  if (p.coin < item.price) {
    audio.playWrong();
    return showToast(`Bạn cần ${item.price} 🪙 (hiện có ${formatCoin(p.coin)} 🪙)!`);
  }

  p.coin = round2(p.coin - item.price);
  const patch = { coin: p.coin };

  if (itemId === "streak_shield") {
    p.shields += 1;
    patch.shields = p.shields;
    showToast(`🛡️ Đã mua Khiên giữ chuỗi (${p.shields}/3)!`);
  } else if (itemId === "xp_boost") {
    p.xpBoostTurns += 5;
    patch.xpBoostTurns = p.xpBoostTurns;
    showToast(`⚡ Đã kích hoạt +5 lượt x2 XP (tổng ${p.xpBoostTurns} lượt)!`);
  } else if (itemId === "hint_charm") {
    p.hintCharms += 1;
    patch.hintCharms = p.hintCharms;
    showToast(`🔮 Đã mua 1 Bùa Gợi ý 50/50 (đang có ${p.hintCharms})!`);
  } else if (itemId === "gender_swap") {
    p.gender = p.gender === "male" ? "female" : "male";
    patch.gender = p.gender;
    showToast(`🎭 Đã chuyển sang nhân vật ${p.gender === "male" ? "Nam" : "Nữ"}!`);
  }

  audio.playWin();
  renderHUD();
  renderHome();
  renderShopTab();
  await syncProfileToFirebase(patch);
}

async function performGachaPull(count) {
  const p = state.profile;
  if (!isChristmasBannerActive()) {
    audio.playWrong();
    renderShopTab();
    return showToast("Vòng quay Giáng Sinh đã kết thúc! Skin đã chuyển sang Shop Bụi.");
  }

  const totalCost = count * GACHA_COST_1;
  if (p.coin < totalCost) {
    audio.playWrong();
    return showToast(`Không đủ Coin! Cần ${totalCost} 🪙 (hiện có ${formatCoin(p.coin)} 🪙).`);
  }

  p.coin = round2(p.coin - totalCost);
  const results = [];
  let anySkin = false;

  for (let i = 0; i < count; i++) {
    const nextPull = p.gachaPity + 1;
    const chance = getSecretPullChance(p.gachaPity);

    const hitSkin = Math.random() < chance;
    if (hitSkin) {
      anySkin = true;
      p.gachaPity = 0;
      const winFeatured = Math.random() < 0.5;

      if (winFeatured) {
        if (!p.ownedSkins.includes("christmas")) {
          p.ownedSkins.push("christmas");
          results.push({ kind: "skin", skinId: "christmas", isFeatured: true });
        } else {
          p.dust += DUPE_DUST_REWARD;
          results.push({ kind: "dupe", skinId: "christmas", dust: DUPE_DUST_REWARD, label: "Trùng Giáng Sinh → +40 ✨" });
        }
      } else {
        const unownedStd = STANDARD_SKIN_IDS.filter((id) => !p.ownedSkins.includes(id));
        if (unownedStd.length > 0) {
          const picked = unownedStd[Math.floor(Math.random() * unownedStd.length)];
          p.ownedSkins.push(picked);
          results.push({ kind: "skin", skinId: picked, isFeatured: false });
        } else {
          p.dust += DUPE_DUST_REWARD;
          results.push({ kind: "dupe", skinId: null, dust: DUPE_DUST_REWARD, label: "Full 5 skin lệch → +40 ✨" });
        }
      }
    } else {
      p.gachaPity = nextPull;
      p.dust += 1;
      results.push({ kind: "dust", dust: 1 });
    }
  }

  if (anySkin) audio.playWin();
  else audio.playCorrect();

  renderHUD();
  renderShopTab();
  showGachaResultModal(results);

  await syncProfileToFirebase({
    coin: p.coin,
    dust: p.dust,
    gachaPity: p.gachaPity,
    ownedSkins: p.ownedSkins
  });
}

function showGachaResultModal(results) {
  const p = state.profile;
  const totalDust = results.reduce((sum, r) => sum + (r.dust || 0), 0);
  const newSkins = results.filter((r) => r.kind === "skin");

  $("gacha-result-title").textContent =
    newSkins.length > 0 ? `🌟 TRÚNG ${newSkins.length} TRANG PHỤC MỚI!` : `✨ Kết Quả Quay (${results.length} lượt)`;

  const cardsHtml = results
    .map((r) => {
      if (r.kind === "skin") {
        const sk = SKINS[r.skinId];
        return `
          <div class="pull-card ${r.isFeatured ? "hit-featured" : "hit-standard"}">
            ${renderChibiSVG(p.gender, r.skinId, "full")}
            <div class="pull-card-name">${sk.name}</div>
            <div class="pull-card-tag" style="color:${r.isFeatured ? "#b45309" : "#6d28d9"}">
              ${r.isFeatured ? "🎄 GIỚI HẠN MỚI!" : "⭐ SKIN LỆCH MỚI!"}
            </div>
          </div>`;
      }
      if (r.kind === "dupe") {
        return `
          <div class="pull-card hit-dupe">
            <div style="font-size:38px;margin:14px 0 8px;">✨</div>
            <div class="pull-card-name">+${r.dust} Bụi ánh sáng</div>
            <div class="pull-card-tag">${r.label}</div>
          </div>`;
      }
      return `
        <div class="pull-card">
          <div style="font-size:30px;margin:12px 0 4px;">✨</div>
          <div class="pull-card-name">+1 Bụi ánh sáng</div>
          <div class="pull-card-tag">Tích lũy đổi skin</div>
        </div>`;
    })
    .join("");

  $("gacha-result-body").innerHTML = `
    <div style="text-align:center;font-size:13px;font-weight:800;color:#475569;margin-bottom:10px;">
      Tổng nhận: ${newSkins.length} Skin mới • +${totalDust} ✨ Bụi ánh sáng | Pity hiện tại: ${p.gachaPity}/${GACHA_PITY_MAX}
    </div>
    <div class="pull-grid ${results.length === 1 ? "single" : ""}">${cardsHtml}</div>
  `;

  $("modal-gacha-result").classList.remove("hidden");
}

async function buySkinWithDust(skinId) {
  const sk = SKINS[skinId];
  const p = state.profile;
  if (!sk || !p) return;

  if (p.ownedSkins.includes(skinId)) return showToast("Bạn đã sở hữu bộ trang phục này!");
  if (skinId === "christmas" && isChristmasBannerActive()) {
    return showToast("Bộ Giáng Sinh sẽ mở đổi bằng Bụi sau 00:00 ngày 20/01/2027!");
  }
  if (p.dust < sk.dustCost) {
    audio.playWrong();
    return showToast(`Cần ${sk.dustCost} ✨ Bụi ánh sáng (hiện có ${p.dust} ✨)!`);
  }

  p.dust -= sk.dustCost;
  p.ownedSkins.push(skinId);
  audio.playWin();
  renderShopTab();
  showToast(`🎉 Đã đổi thành công bộ "${sk.name}"! Vào Tủ đồ để mặc ngay nhé!`);

  await syncProfileToFirebase({
    dust: p.dust,
    ownedSkins: p.ownedSkins
  });
}

// ===== TỦ ĐỒ (MẶC THEO SET - KHÔNG MẶC LẺ) =====
function openWardrobeModal() {
  state.wardrobePreviewSkin = state.profile.equippedSkin || "default";
  $("modal-wardrobe").classList.remove("hidden");
  renderWardrobe();
}

function renderWardrobe() {
  const p = state.profile;
  const previewId = state.wardrobePreviewSkin;
  const sk = SKINS[previewId] || SKINS.default;
  const owned = p.ownedSkins.includes(previewId);
  const equipped = p.equippedSkin === previewId;

  let actionBtn = "";
  if (equipped) {
    actionBtn = `<button class="btn-outline full-width" disabled>✓ Đang mặc bộ này</button>`;
  } else if (owned) {
    actionBtn = `<button id="btn-equip-skin" class="btn-green full-width">Mặc nguyên set này</button>`;
  } else {
    const hint =
      previewId === "christmas"
        ? isChristmasBannerActive()
          ? "Mở ở Vòng quay Giáng Sinh"
          : "Đổi 160 ✨ ở Shop Bụi"
        : "Quay Vòng quay hoặc đổi 80 ✨ ở Shop Bụi";
    actionBtn = `<button id="btn-goto-shop-from-wardrobe" class="btn-gold full-width">🔒 ${hint}</button>`;
  }

  const gridHtml = ALL_SKIN_IDS.map((id) => {
    const item = SKINS[id];
    const isOwned = p.ownedSkins.includes(id);
    const isEq = p.equippedSkin === id;
    const isSel = previewId === id;
    const cls = [
      "skin-card",
      isEq ? "equipped" : "",
      isSel ? "selected-preview" : "",
      !isOwned ? "locked-skin" : ""
    ].join(" ");
    const rarityCls = item.category === "event" ? "event" : item.category === "base" ? "base" : "";
    const statusText = isEq ? "✓ Đang mặc" : isOwned ? "Đã mở khóa" : "🔒 Chưa sở hữu";

    return `
      <div class="${cls}" data-preview-skin="${id}">
        ${renderChibiSVG(p.gender, id, "full")}
        <span class="skin-rarity ${rarityCls}">${item.rarity}</span>
        <div class="skin-card-name">${item.name}</div>
        <div style="font-size:11px;font-weight:800;color:${isEq ? "#16a34a" : isOwned ? "#2563eb" : "#64748b"}">${statusText}</div>
      </div>
    `;
  }).join("");

  $("wardrobe-body").innerHTML = `
    <div class="wardrobe-stage">
      <div class="wardrobe-stage-svg">${renderChibiSVG(p.gender, previewId, "full")}</div>
      <div class="wardrobe-stage-info">
        <span class="skin-rarity ${sk.category === "event" ? "event" : sk.category === "base" ? "base" : ""}">${sk.rarity} • Set ${p.gender === "male" ? "Nam" : "Nữ"}</span>
        <div class="wardrobe-stage-name" style="margin-top:4px;">${sk.name}</div>
        <div class="wardrobe-stage-desc">${sk.desc}</div>
        ${actionBtn}
      </div>
    </div>

    <div class="section-heading">Bộ sưu tập trang phục (${p.ownedSkins.length} / ${ALL_SKIN_IDS.length} set)</div>
    <div class="skin-grid">${gridHtml}</div>
  `;

  $("wardrobe-body").querySelectorAll("[data-preview-skin]").forEach((card) => {
    card.onclick = () => {
      audio.playClick();
      state.wardrobePreviewSkin = card.dataset.previewSkin;
      renderWardrobe();
    };
  });

  const equipBtn = $("btn-equip-skin");
  if (equipBtn) {
    equipBtn.onclick = async () => {
      audio.playWin();
      p.equippedSkin = previewId;
      renderHUD();
      renderHome();
      if ($("screen-map").classList.contains("active")) renderMap();
      renderWardrobe();
      showToast(`👗 Đã mặc bộ "${sk.name}"!`);
      await syncProfileToFirebase({ equippedSkin: p.equippedSkin });
    };
  }

  const goShopBtn = $("btn-goto-shop-from-wardrobe");
  if (goShopBtn) {
    goShopBtn.onclick = () => {
      audio.playClick();
      $("modal-wardrobe").classList.add("hidden");
      openShopModal(previewId === "christmas" && isChristmasBannerActive() ? "gacha" : "dust");
    };
  }
}

// ===== BẢN ĐỒ LỘ TRÌNH TỪ DƯỚI LÊN TRÊN =====
async function openGradeMap(grade) {
  try {
    const res = await fetch(`data/map_${grade}.json?v=12`);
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
  syncProfileToFirebase({ lastClass: grade, currentNode: state.profile.currentNode });

  renderMap();
  showScreen("screen-map");
}

function indexMapNodes(node, parentId) {
  if (parentId === null) state.nodeIndex = {};
  state.nodeIndex[node.id] = { node, parentId };
  if (node.children) node.children.forEach((child) => indexMapNodes(child, node.id));
  if (node.steps) node.steps.forEach((step) => indexMapNodes(step, node.id));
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

  const bcEl = $("map-breadcrumb");
  bcEl.innerHTML = "";
  state.activePath.forEach((id, idx) => {
    const info = state.nodeIndex[id];
    const span = document.createElement("span");
    span.className = "crumb-item";
    span.textContent = info.node.shortTitle || info.node.title;
    if (idx < state.activePath.length - 1) span.onclick = () => dashBackTo(idx);
    bcEl.appendChild(span);
    if (idx < state.activePath.length - 1) {
      const sep = document.createElement("span");
      sep.textContent = "›";
      sep.style.color = "#94a3b8";
      bcEl.appendChild(sep);
    }
  });

  state.activePath.forEach((id, idx) => {
    const info = state.nodeIndex[id];
    const row = document.createElement("div");
    row.className = "map-row" + (idx < state.activePath.length - 1 ? " ancestor-row" : "");
    row.appendChild(createNodeElement(info.node, id === currentId, idx));
    rowsEl.appendChild(row);
  });

  const currentNode = state.nodeIndex[currentId].node;

  if (currentNode.children && currentNode.children.length > 0) {
    const t1 = currentNode.children.filter((c) => !c.tier || c.tier === 1);
    const t2 = currentNode.children.filter((c) => c.tier === 2);
    const t3 = currentNode.children.filter((c) => c.tier === 3);

    [t1, t2, t3].forEach((group) => {
      if (group.length > 0) {
        const r = document.createElement("div");
        r.className = "map-row";
        group.forEach((child) => r.appendChild(createNodeElement(child, false, null, child.afterNode || currentId)));
        rowsEl.appendChild(r);
      }
    });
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
      extras.forEach((ex) => r3.appendChild(createNodeElement(ex, false, null, exercise ? exercise.id : currentId)));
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
  if (lock.total >= 2) ringBox.innerHTML = buildMultiLockRingSVG(lock.done, lock.total);

  const btn = document.createElement("button");
  btn.className = "node-btn " + getNodeColorClass(node.type, done, lock.unlocked);
  btn.innerHTML = lock.unlocked ? getNodeIcon(node.type, done) : "🔒";
  btn.onclick = () => handleNodeClick(node, ancestorIdx, lock);
  ringBox.appendChild(btn);

  if (isHere) {
    const token = document.createElement("div");
    token.className = "char-token";
    token.innerHTML = renderChibiSVG(state.profile.gender, state.profile.equippedSkin, "avatar");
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
  if (done && ["theory", "exercise", "hard", "tadao", "review", "review_chapter", "exam_pack"].includes(type)) {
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
    review_chapter: "node-review",
    exam_pack: "node-exam_pack"
  };
  return map[type] || "node-branch";
}

function getNodeIcon(type, done) {
  if (done && ["theory", "exercise", "hard", "tadao", "review", "review_chapter", "exam_pack"].includes(type)) return "✓";
  const icons = {
    start: "🚩",
    branch: "📘",
    theory: "📖",
    exercise: "✏️",
    hard: "🔥",
    tadao: "⚡",
    review: "🏆",
    review_chapter: "👑",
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
  syncProfileToFirebase({ currentNode: nodeId });
}

// ===== MỞ FILE JSON NỘI DUNG =====
async function openContentFile(node) {
  try {
    const res = await fetch(`${node.file}?v=12`);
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

// ===== LÝ THUYẾT (TỪNG PHẦN KHI HỌC MỚI • TOÀN BỘ KHI ÔN LẠI) & TÀ ĐẠO (0 COIN) =====
function buildSectionCardHtml(sec, isTadao) {
  return `
    <div class="${isTadao ? "tadao-card" : "theory-card"}">
      <h3 style="margin-bottom:6px;font-size:15.5px;">${sec.heading}</h3>
      <div>${sec.content}</div>
      ${sec.table ? sec.table : ""}
      ${
        sec.diagram
          ? `<div class="diagram-box">${sec.diagram}${
              sec.diagramCaption ? `<div class="diagram-caption">${sec.diagramCaption}</div>` : ""
            }</div>`
          : ""
      }
      ${sec.example ? `<div class="example-box"><strong>Ví dụ:</strong> ${sec.example}</div>` : ""}
      ${sec.note ? `<div class="note-box">💡 <strong>Lưu ý:</strong> ${sec.note}</div>` : ""}
      ${sec.casio ? `<div class="casio-box">🧮 <strong>Casio:</strong> ${sec.casio}</div>` : ""}
    </div>`;
}

function renderTheoryView(node, data) {
  const body = $("content-body");
  const footer = $("content-footer");
  const isTadao = data.mode === "tadao";
  const alreadyDone = isCompleted(node.id);
  const sections = data.sections || [];
  const coinReward = isTadao ? 0 : alreadyDone ? 0 : data.rewardCoin ?? 20;
  const xpReward = alreadyDone ? 5 : data.rewardXp ?? (isTadao ? 25 : 20);
  const qualifiesForStreak = !isTadao && !alreadyDone; // Chỉ bài học lý thuyết MỚI mới tăng chuỗi

  // Nếu đã học xong trước đó -> hiển thị toàn bộ hàng loạt để ôn nhanh
  if (alreadyDone || sections.length <= 1) {
    body.innerHTML =
      (alreadyDone
        ? `<div class="replay-banner">✓ Bạn đã học xong bài này — đang hiển thị toàn bộ để tra cứu nhanh.</div>`
        : "") + sections.map((sec) => buildSectionCardHtml(sec, isTadao)).join("");
    renderMath(body);

    const rewardText =
      coinReward > 0
        ? `Hoàn thành bài học! (+${xpReward} XP, +${coinReward} 🪙${qualifiesForStreak ? ", 🔥 Chuỗi" : ""})`
        : isTadao
        ? `Đã nắm bí kíp! (+${xpReward} XP • Tà đạo không cộng Coin)`
        : `Ôn lại xong! (+${xpReward} XP)`;

    footer.innerHTML = `<button id="btn-finish-theory" class="btn-green full-width">${rewardText}</button>`;
    $("btn-finish-theory").onclick = async () => {
      await completeLessonOrTadao(node.id, xpReward, coinReward, qualifiesForStreak);
      $("modal-content").classList.add("hidden");
    };
    return;
  }

  // Chưa học xong -> học từng phần một, bấm Next qua phần tiếp theo
  let stepIdx = 0;

  function renderStep() {
    const sec = sections[stepIdx];
    const pct = Math.round(((stepIdx + 1) / sections.length) * 100);
    body.innerHTML = `
      <div class="theory-step-header">
        <span>${isTadao ? "⚡ Bí kíp" : "📖 Phần kiến thức"} ${stepIdx + 1} / ${sections.length}</span>
        <span>${pct}%</span>
      </div>
      <div class="theory-step-bar"><div class="theory-step-fill" style="width:${pct}%"></div></div>
      ${buildSectionCardHtml(sec, isTadao)}
    `;
    body.scrollTop = 0;
    renderMath(body);

    const isLast = stepIdx === sections.length - 1;
    const nextLabel = isLast
      ? coinReward > 0
        ? `Hoàn thành! (+${xpReward} XP, +${coinReward} 🪙)`
        : `Đã nắm xong! (+${xpReward} XP)`
      : `Tiếp theo (${stepIdx + 2}/${sections.length}) →`;

    footer.innerHTML = `
      <div class="theory-step-footer">
        <button id="btn-step-prev" class="btn-outline" ${stepIdx === 0 ? "disabled" : ""}>← Trước</button>
        <button id="btn-step-next" class="${isLast ? "btn-green" : "btn-primary"}" style="margin-top:0">${nextLabel}</button>
      </div>
    `;

    $("btn-step-prev").onclick = () => {
      if (stepIdx > 0) {
        audio.playClick();
        stepIdx--;
        renderStep();
      }
    };
    $("btn-step-next").onclick = async () => {
      if (!isLast) {
        audio.playClick();
        stepIdx++;
        renderStep();
      } else {
        await completeLessonOrTadao(node.id, xpReward, coinReward, qualifiesForStreak);
        $("modal-content").classList.add("hidden");
      }
    };
  }

  renderStep();
}

async function completeLessonOrTadao(nodeId, baseXp, addCoin, qualifiesForStreak) {
  audio.playWin();
  const p = state.profile;
  if (!isCompleted(nodeId)) p.completedNodes = [...p.completedNodes, nodeId];

  const { finalXp, usedBuff } = applyXpWithBuff(p, baseXp);
  p.coin = round2(p.coin + addCoin);

  let shieldMsg = null;
  let streakAdded = false;
  if (qualifiesForStreak) {
    const prevDate = p.lastStudyDate;
    shieldMsg = applyStudyStreak(p);
    streakAdded = prevDate !== todayStr();
  }

  renderHUD();
  renderMap();
  showToast(
    shieldMsg ||
      `+${finalXp} XP${usedBuff ? " (x2!)" : ""}${addCoin > 0 ? ` • +${formatCoin(addCoin)} 🪙` : ""}${
        streakAdded ? ` • 🔥 Chuỗi ${p.streak} ngày!` : ""
      }`
  );

  await syncProfileToFirebase({
    xp: p.xp,
    level: p.level,
    coin: p.coin,
    xpBoostTurns: p.xpBoostTurns,
    streak: p.streak,
    shields: p.shields,
    lastStudyDate: p.lastStudyDate,
    completedNodes: p.completedNodes
  });
}

// ===== BÀI TẬP THƯỜNG: CHIA COIN TỪNG CÂU + KHÔNG NHẬN LẠI CÂU ĐÃ ĐÚNG =====
function getQuizDefaultTotalCoin(nodeType) {
  if (nodeType === "hard") return 40;
  if (nodeType === "review") return 60;
  if (nodeType === "review_chapter") return 120;
  return 20; // exercise dễ/vừa
}

function startQuizView(node, data) {
  const questions = data.questions || [];
  const defaultTotal = data.rewardCoin ?? getQuizDefaultTotalCoin(node.type);
  const perQuestionCoins = questions.map((q) =>
    q.coin !== undefined ? round2(q.coin) : round2(defaultTotal / Math.max(1, questions.length))
  );

  let idx = 0;
  let score = 0;
  let runNewCoin = 0;
  const runNewlyEarnedMap = {};

  function diffBadgeHtml(diff) {
    if (!diff) return "";
    const map = { easy: ["Dễ", "diff-easy"], medium: ["Vừa", "diff-medium"], hard: ["Khó", "diff-hard"] };
    const [label, cls] = map[diff] || [diff, "diff-medium"];
    return `<span class="diff-badge ${cls}">${label}</span>`;
  }

  function renderQuestion() {
    const q = questions[idx];
    const qKey = `${node.id}__q${idx}`;
    const qCoin = perQuestionCoins[idx];
    const prevEarned = state.profile.questionCoinEarned[qKey] || 0;
    const remainCoin = round2(Math.max(0, qCoin - prevEarned));

    const body = $("content-body");
    const footer = $("content-footer");
    let hintUsed = false;

    const hintBtnHtml =
      state.profile.hintCharms > 0
        ? `<button type="button" id="btn-use-hint" class="btn-hint-inline">🔮 Gợi ý (${state.profile.hintCharms})</button>`
        : "";

    let html = `<div class="quiz-top-meta">
      <div class="quiz-progress">Câu ${idx + 1} / ${questions.length}</div>
      <div style="display:flex;gap:5px;align-items:center;">
        ${diffBadgeHtml(q.difficulty)}
        <span class="coin-tag ${remainCoin <= 0 ? "claimed" : ""}">
          ${remainCoin > 0 ? `+${formatCoin(remainCoin)} 🪙` : "✓ Đã nhận Coin"}
        </span>
        ${hintBtnHtml}
      </div>
    </div>`;

    html += `<div class="quiz-question">${q.prompt}</div>`;

    if (q.type === "mcq") {
      html += q.options.map((opt, i) => `<button class="option-btn" data-idx="${i}">${opt}</button>`).join("");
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

    html += `<div id="quiz-hint-area"></div><div id="quiz-feedback"></div>`;
    body.innerHTML = html;
    renderMath(body);

    let selectedMcq = null;
    const tfPicked = {};

    const hintBtn = $("btn-use-hint");
    if (hintBtn) {
      hintBtn.onclick = async () => {
        if (hintUsed || state.profile.hintCharms <= 0) return;
        hintUsed = true;
        state.profile.hintCharms -= 1;
        hintBtn.disabled = true;
        hintBtn.textContent = "🔮 Đã dùng";
        audio.playCorrect();

        if (q.type === "mcq") {
          const wrongIdxs = q.options.map((_, i) => i).filter((i) => i !== q.answer);
          const toElim = wrongIdxs.sort(() => Math.random() - 0.5).slice(0, 2);
          body.querySelectorAll(".option-btn").forEach((b) => {
            if (toElim.includes(Number(b.dataset.idx))) b.classList.add("eliminated");
          });
          showToast("🔮 Đã loại 2 đáp án sai!");
        } else if (q.type === "true_false") {
          const st0 = q.statements[0];
          $("quiz-hint-area").innerHTML = `<div class="note-box">🔮 <strong>Gợi ý:</strong> Ý đầu tiên là <strong>${
            st0.answer ? "ĐÚNG" : "SAI"
          }</strong>!</div>`;
        } else if (q.type === "short_answer") {
          const ansStr = String(Array.isArray(q.answer) ? q.answer[0] : q.answer);
          $("quiz-hint-area").innerHTML = `<div class="note-box">🔮 <strong>Gợi ý:</strong> Kết quả có ${ansStr.length} ký tự và bắt đầu bằng "<strong>${ansStr[0]}</strong>".</div>`;
        }
        await syncProfileToFirebase({ hintCharms: state.profile.hintCharms });
      };
    }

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

      if (hintBtn) hintBtn.disabled = true;

      let coinNote = "";
      if (isRight) {
        score++;
        audio.playCorrect();
        if (remainCoin > 0) {
          runNewCoin = round2(runNewCoin + remainCoin);
          runNewlyEarnedMap[qKey] = qCoin;
          coinNote = ` (+${formatCoin(remainCoin)} 🪙)`;
        } else {
          coinNote = " (Câu này đã nhận Coin trước đó)";
        }
      } else {
        audio.playWrong();
      }

      const fb = $("quiz-feedback");
      fb.className = "feedback-box " + (isRight ? "ok" : "fail");
      const ansHint =
        !isRight && q.type === "short_answer"
          ? `<br/><strong>Đáp án đúng:</strong> ${Array.isArray(q.answer) ? q.answer[0] : q.answer}`
          : "";
      fb.innerHTML = `<strong>${isRight ? "Chính xác!" + coinNote : "Chưa đúng rồi!"}</strong>${ansHint}<br/>${q.explanation || ""}`;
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

  async function showQuizResult() {
    const passRate = questions.length > 0 ? score / questions.length : 1;
    const passed = passRate >= 0.6;
    const p = state.profile;
    const alreadyDone = isCompleted(node.id);

    // Trao ngay coin cho những câu MỚI làm đúng (kể cả chưa đạt 60%, tránh mất công & đúng luật không nhận lại)
    const earnedCoinNow = runNewCoin;
    let earnedXpNow = 0;
    let usedBuff = false;
    let shieldMsg = null;

    if (earnedCoinNow > 0 || passed) {
      Object.assign(p.questionCoinEarned, runNewlyEarnedMap);
      p.coin = round2(p.coin + earnedCoinNow);

      if (passed) {
        if (!alreadyDone) p.completedNodes = [...p.completedNodes, node.id];
        const baseXp = alreadyDone ? 10 : data.rewardXp || 30;
        const xpRes = applyXpWithBuff(p, baseXp);
        earnedXpNow = xpRes.finalXp;
        usedBuff = xpRes.usedBuff;
        shieldMsg = applyStudyStreak(p);
        audio.playWin();
      }

      renderHUD();
      renderMap();

      await syncProfileToFirebase({
        xp: p.xp,
        level: p.level,
        coin: p.coin,
        xpBoostTurns: p.xpBoostTurns,
        streak: p.streak,
        shields: p.shields,
        lastStudyDate: p.lastStudyDate,
        completedNodes: p.completedNodes,
        questionCoinEarned: p.questionCoinEarned
      });
    }

    if (shieldMsg) showToast(shieldMsg);

    const body = $("content-body");
    const footer = $("content-footer");

    body.innerHTML = `
      <div class="center-box" style="padding:24px 10px;text-align:center;">
        <div style="font-size:52px;">${passed ? "🎉" : "💪"}</div>
        <h2>${passed ? "Hoàn thành trọn bộ!" : "Chưa đạt 60% để hoàn thành"}</h2>
        <p style="font-size:18px;font-weight:800;color:#2563eb;">Đúng ${score} / ${questions.length} câu</p>
        <div class="note-box" style="width:100%;text-align:center;">
          <strong>Thưởng lượt này:</strong>
          +${earnedXpNow} XP${usedBuff ? " (x2!)" : ""} •
          <strong>+${formatCoin(earnedCoinNow)} 🪙</strong>
          ${
            earnedCoinNow === 0 && score > 0
              ? "<br/><small>Các câu bạn làm đúng đều đã nhận Coin ở lượt trước.</small>"
              : ""
          }
        </div>
        <p style="color:#64748b;font-size:13px;">${
          passed
            ? "Bạn có thể làm lại để gỡ Coin ở những câu vừa làm sai!"
            : "Các câu làm đúng vừa rồi đã cộng Coin. Bấm làm lại để gỡ các câu sai nhé!"
        }</p>
      </div>
    `;

    footer.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button id="btn-retry-quiz" class="btn-outline">Làm lại</button>
        <button id="btn-close-quiz" class="btn-green">Quay lại bản đồ</button>
      </div>
    `;
    $("btn-retry-quiz").onclick = () => startQuizView(node, data);
    $("btn-close-quiz").onclick = () => {
      audio.playClick();
      $("modal-content").classList.add("hidden");
    };
  }

  renderQuestion();
}

// ===== BỘ ĐỀ ÔN TẬP THÊM (FORM 3-4-3: BÀI 100 COIN / CHƯƠNG 200 COIN) =====
function getExamMaxCoin(scope, explicitMax) {
  if (typeof explicitMax === "number" && explicitMax > 0) return explicitMax;
  if (scope === "final") return 300;
  if (scope === "midterm") return 250;
  if (scope === "chapter") return 200;
  return 100;
}

function renderExamPackMenu(node, packData) {
  $("content-title").textContent = packData.title || node.title;
  const scores = state.profile.examScores || {};
  const body = $("content-body");

  const exams = packData.exams || [];
  const passedCount = exams.filter((ex) => (scores[ex.id] || 0) >= 6).length;
  const maxCoin = getExamMaxCoin(packData.scope, packData.maxCoin);
  const perPt = maxCoin / 10;
  const exSample = formatCoin(round2(5.25 * perPt));

  let html = `
    <div class="exam-pack-intro">
      <strong>Cấu trúc chuẩn 3 – 4 – 3 (Thang 10 điểm • Tối đa ${maxCoin} 🪙/đề):</strong><br/>
      • Phần I: 12 TN (3,0 đ) • Phần II: 4 Đ/S (4,0 đ) • Phần III: 6 TLN (3,0 đ)<br/>
      • <strong>Quy đổi Coin:</strong> 1 điểm = ${formatCoin(perPt)} 🪙 (VD: 5,25 đ = ${exSample} 🪙). Câu đã đúng & nhận Coin rồi sẽ không cộng lại khi làm lại!<br/>
      • <strong>Chuỗi ngày học:</strong> Làm đạt <strong>trên 5,0 điểm</strong> sẽ được tính tăng 🔥 Chuỗi.<br/>
      <strong>Tiến độ:</strong> ${passedCount} / ${exams.length} đề đạt (≥ 6,0 điểm)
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
          <div class="exam-card-sub">${ex.subtitle || `22 câu • Form 3 – 4 – 3 • Tối đa ${maxCoin} 🪙`}</div>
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
        const res = await fetch(`${exMeta.file}?v=12`);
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
  const maxCoin = getExamMaxCoin(examData.scope || (packData && packData.scope), examData.maxCoin || (packData && packData.maxCoin));
  const coinMultiplier = maxCoin / 10; // 10đ = 100 (bài) | 200 (chương) | 250 (giữa kỳ) | 300 (cuối kỳ)

  let idx = 0;
  let submitted = false;
  const userAnswers = {};
  let gradingResult = null;
  let rewardInfo = null;

  $("content-title").textContent = examData.title || "Đề thi Form 3 – 4 – 3";

  function isAnswered(qIdx) {
    const q = questions[qIdx];
    const ans = userAnswers[qIdx];
    if (q.type === "mcq") return ans !== undefined;
    if (q.type === "true_false") return ans && Object.keys(ans).length === q.statements.length;
    if (q.type === "short_answer") return typeof ans === "string" && ans.trim().length > 0;
    return false;
  }

  function gradeExam() {
    let p1 = 0, p2 = 0, p3 = 0;
    const details = [];

    questions.forEach((q, i) => {
      const ans = userAnswers[i];
      if (q.type === "mcq") {
        const ok = ans === q.answer;
        const pts = ok ? 0.25 : 0;
        p1 += pts;
        details.push({ pts, max: 0.25, coinVal: round2(pts * coinMultiplier), status: ok ? "ok" : "fail" });
      } else if (q.type === "true_false") {
        let rightCount = 0;
        q.statements.forEach((st, si) => {
          if (ans && ans[si] === st.answer) rightCount++;
        });
        const table = [0, 0.1, 0.25, 0.5, 1.0];
        const pts = table[rightCount] || 0;
        p2 += pts;
        const status = rightCount === 4 ? "ok" : rightCount === 0 ? "fail" : "part";
        details.push({ pts, max: 1.0, rightCount, coinVal: round2(pts * coinMultiplier), status });
      } else if (q.type === "short_answer") {
        const ok = checkShortAnswer(ans || "", q.answer);
        const pts = ok ? 0.5 : 0;
        p3 += pts;
        details.push({ pts, max: 0.5, coinVal: round2(pts * coinMultiplier), status: ok ? "ok" : "fail" });
      }
    });

    const total = round2(p1 + p2 + p3);
    return {
      p1: round2(p1),
      p2: round2(p2),
      p3: round2(p3),
      total,
      totalCoinEquivalent: round2(total * coinMultiplier),
      details
    };
  }

  function partBannerText(q) {
    if (q.part === 1 || q.type === "mcq")
      return `PHẦN I: Trắc nghiệm 4 đáp án (0,25 đ = ${formatCoin(0.25 * coinMultiplier)} 🪙 / câu)`;
    if (q.part === 2 || q.type === "true_false")
      return `PHẦN II: Đúng / Sai 4 ý (tối đa 1,0 đ = ${formatCoin(1.0 * coinMultiplier)} 🪙 / câu)`;
    return `PHẦN III: Trả lời ngắn (0,5 đ = ${formatCoin(0.5 * coinMultiplier)} 🪙 / câu)`;
  }

  function renderExamQuestion() {
    const q = questions[idx];
    const body = $("content-body");
    const footer = $("content-footer");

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
      const deltaC = rewardInfo ? rewardInfo.perQuestionDelta[idx] : 0;
      const okClass = d.status === "ok" ? "ok" : "fail";
      const ansLine =
        q.type === "short_answer"
          ? `<br/><strong>Đáp án chuẩn:</strong> ${Array.isArray(q.answer) ? q.answer[0] : q.answer}`
          : "";
      const coinLine =
        deltaC > 0
          ? ` • Nhận mới +${formatCoin(deltaC)} 🪙`
          : d.coinVal > 0
          ? " • (Đã nhận Coin câu này trước đó)"
          : "";
      html += `<div class="feedback-box ${okClass}">
        <strong>Điểm câu này: ${d.pts} / ${d.max} đ${coinLine}</strong>${ansLine}<br/>
        ${q.explanation || ""}
      </div>`;
    }

    body.innerHTML = html;
    renderMath(body);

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
        if (idx > 0) { audio.playClick(); idx--; renderExamQuestion(); }
      };
      $("btn-ex-next").onclick = () => {
        if (idx < questions.length - 1) { audio.playClick(); idx++; renderExamQuestion(); }
      };
      $("btn-ex-submit").onclick = async () => {
        const missing = questions.length - questions.filter((_, i) => isAnswered(i)).length;
        if (missing > 0 && !confirm(`Bạn còn ${missing} câu chưa điền đủ. Vẫn nộp bài chứ?`)) return;
        submitted = true;
        gradingResult = gradeExam();
        rewardInfo = await saveExamOutcome(packNode, examData, gradingResult);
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
        if (idx > 0) { audio.playClick(); idx--; renderExamQuestion(); }
      };
      $("btn-ex-next").onclick = () => {
        if (idx < questions.length - 1) { audio.playClick(); idx++; renderExamQuestion(); }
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
      <div style="text-align:center;padding:10px 4px;">
        <div style="font-size:46px;">${passed ? "🏆" : "📝"}</div>
        <h2 style="margin-top:4px;">${passed ? "Đạt yêu cầu!" : "Chưa đạt (cần ≥ 6,0 đ)"}</h2>
        <div style="font-size:32px;font-weight:900;color:${passed ? "#16a34a" : "#dc2626"};margin:6px 0;">
          ${r.total.toFixed(2).replace(".", ",")} / 10,00
        </div>
        <div class="score-summary-grid">
          <div class="score-box"><strong>${r.p1.toFixed(2)}/3</strong><span>Phần I (TN)</span></div>
          <div class="score-box"><strong>${r.p2.toFixed(2)}/4</strong><span>Phần II (Đ/S)</span></div>
          <div class="score-box"><strong>${r.p3.toFixed(2)}/3</strong><span>Phần III (TLN)</span></div>
        </div>
        <div class="note-box" style="text-align:center;">
          Giá trị Coin của bài làm: <strong>${formatCoin(r.totalCoinEquivalent)} 🪙</strong><br/>
          Coin thực nhận mới (chỉ tính câu trước chưa đúng): <strong>+${formatCoin(rewardInfo.addedCoin)} 🪙</strong> •
          <strong>+${rewardInfo.addedXp} XP${rewardInfo.usedBuff ? " (x2!)" : ""}</strong>
        </div>
        <p style="font-size:12.5px;color:#64748b;margin-top:8px;">
          Bấm <strong>Xem giải chi tiết</strong> để xem đáp án từng câu và các câu bạn vừa gỡ thêm Coin!
        </p>
      </div>
    `;

    footer.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button id="btn-review-detail" class="btn-primary" style="margin-top:0">Xem giải chi tiết</button>
        <button id="btn-back-pack" class="btn-green">${packData ? `Danh sách ${(packData.exams || []).length} đề` : "Hoàn tất"}</button>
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
  const examId = examData.id || packNode.id;
  const prevBest = p.examScores[examId] ?? -1;
  if (result.total > prevBest) p.examScores[examId] = result.total;

  // Chỉ cộng coin cho những câu sai trước đây nay làm đúng (hoặc cải thiện ý Đ/S)
  let addedCoin = 0;
  const perQuestionDelta = [];
  result.details.forEach((d, i) => {
    const qKey = `${examId}__q${i}`;
    const prevEarned = p.questionCoinEarned[qKey] || 0;
    const delta = round2(Math.max(0, d.coinVal - prevEarned));
    perQuestionDelta.push(delta);
    if (delta > 0) {
      p.questionCoinEarned[qKey] = d.coinVal;
      addedCoin = round2(addedCoin + delta);
    }
  });

  const passed = result.total >= 6.0;
  let baseXp = passed ? examData.rewardXp || 60 : 15;
  if (prevBest >= 6.0) baseXp = Math.round(baseXp * 0.35);
  const { finalXp, usedBuff } = applyXpWithBuff(p, baseXp);

  if (passed && !isCompleted(packNode.id)) {
    p.completedNodes = [...p.completedNodes, packNode.id];
  }

  p.coin = round2(p.coin + addedCoin);
  const qualifiesExamStreak = result.total > 5.0;
  let shieldMsg = null;
  if (qualifiesExamStreak) {
    shieldMsg = applyStudyStreak(p);
  }

  if (passed) audio.playWin();
  else audio.playWrong();

  renderHUD();
  renderMap();
  showToast(
    shieldMsg ||
      `Đạt ${result.total.toFixed(2)} đ • +${finalXp} XP${usedBuff ? " (x2!)" : ""} • +${formatCoin(addedCoin)} 🪙`
  );

  await syncProfileToFirebase({
    xp: p.xp,
    level: p.level,
    coin: p.coin,
    xpBoostTurns: p.xpBoostTurns,
    streak: p.streak,
    shields: p.shields,
    lastStudyDate: p.lastStudyDate,
    completedNodes: p.completedNodes,
    examScores: p.examScores,
    questionCoinEarned: p.questionCoinEarned
  });

  return { addedCoin, addedXp: finalXp, usedBuff, perQuestionDelta };
}

initUI();
