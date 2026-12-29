// ===== HỆ THỐNG NHÂN VẬT CHIBI ĐẦY ĐỦ TAY CHÂN & TRANG PHỤC THEO SET =====
// Thời hạn vòng quay Giáng Sinh: trước 00:00 sáng ngày 20/01/2027 (GMT+7)
export const CHRISTMAS_BANNER_END_ISO = "2027-01-20T00:00:00+07:00";
export const CHRISTMAS_BANNER_END_MS = new Date(CHRISTMAS_BANNER_END_ISO).getTime();

export const SKINS = {
  default: {
    id: "default",
    name: "Đồ Thể Thao Mặc Nhà",
    category: "base",
    rarity: "Cơ bản",
    desc: "Áo thun thể thao năng động, thoải mái khi học bài ở nhà.",
    dustCost: 0
  },
  christmas: {
    id: "christmas",
    name: "Giáng Sinh Len Đỏ Trắng",
    category: "event",
    rarity: "Giới hạn ❄️",
    desc: "Áo len đỏ trắng họa tiết bông tuyết, khăn choàng ấm và nón ông già Noel.",
    dustCost: 160,
    bannerEndMs: CHRISTMAS_BANNER_END_MS
  },
  basketball: {
    id: "basketball",
    name: "Đồ Bóng Rổ #10",
    category: "standard",
    rarity: "Skin Lệch",
    desc: "Áo đấu bóng rổ số 10, băng trán thể thao và giày cổ cao cực ngầu.",
    dustCost: 80
  },
  uniform: {
    id: "uniform",
    name: "Đồng Phục Sơ Mi Quần Tây",
    category: "standard",
    rarity: "Skin Lệch",
    desc: "Sơ mi trắng chỉnh tề, quần tây xanh navy chuẩn học sinh cấp 3.",
    dustCost: 80
  },
  football: {
    id: "football",
    name: "Đồ Đá Banh #9",
    category: "standard",
    rarity: "Skin Lệch",
    desc: "Áo sọc cầu thủ số 9, tất cao cổ và giày đinh sẵn sàng ra sân.",
    dustCost: 80
  },
  badminton: {
    id: "badminton",
    name: "Đồ Cầu Lông Thi Đấu",
    category: "standard",
    rarity: "Skin Lệch",
    desc: "Áo polo cầu lông phối màu thể thao, băng cổ tay và giày sân chuyên dụng.",
    dustCost: 80
  },
  pajama: {
    id: "pajama",
    name: "Đồ Bộ Ngủ Dễ Thương",
    category: "standard",
    rarity: "Skin Lệch",
    desc: "Đồ bộ pijama pastel họa tiết xinh xắn, bịt mắt ngủ và dép bông.",
    dustCost: 80
  }
};

export const STANDARD_SKIN_IDS = ["basketball", "uniform", "football", "badminton", "pajama"];
export const EVENT_SKIN_IDS = ["christmas"];
export const ALL_SKIN_IDS = ["default", "christmas", ...STANDARD_SKIN_IDS];

export function isChristmasBannerActive(nowMs = Date.now()) {
  return nowMs < CHRISTMAS_BANNER_END_MS;
}

// ===== DỰNG SVG CHIBI FULL-BODY (NAM / NỮ RIÊNG BIỆT CHO TỪNG SET) =====
export function renderChibiSVG(gender = "male", skinId = "default", mode = "full") {
  const g = gender === "female" ? "female" : "male";
  const s = SKINS[skinId] ? skinId : "default";
  const viewBox = mode === "avatar" ? "26 8 108 108" : "0 0 160 212";

  const pal = getOutfitLayers(g, s);
  const backHair = getBackHair(g, s);
  const frontHair = getFrontHair(g, s);
  const hat = getHeadAccessory(g, s);

  const bgCircle =
    mode === "avatar"
      ? `<circle cx="80" cy="64" r="52" fill="${pal.avatarBg}"/>`
      : `<ellipse cx="80" cy="198" rx="38" ry="8" fill="rgba(15,23,42,0.12)"/>`;

  // Mắt chibi long lanh (Nam sắc nét hơn chút, Nữ thêm hàng mi cong dễ thương)
  const eyeLashes =
    g === "female"
      ? `<path d="M56 69 L53 66 M66 67 L67 64 M94 67 L93 64 M104 69 L107 66" stroke="#1e293b" stroke-width="2" stroke-linecap="round"/>`
      : "";

  return `<svg viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${SKINS[s].name}">
    ${bgCircle}

    <!-- TÓC SAU -->
    ${backHair}

    <!-- CHÂN & GIÀY -->
    ${pal.legs}

    <!-- TAY (TRÁI & PHẢI) -->
    ${pal.arms}

    <!-- THÂN TRÊN & TRANG PHỤC -->
    ${pal.torso}

    <!-- CỔ -->
    <rect x="73" y="96" width="14" height="12" rx="6" fill="#f7c8a0"/>

    <!-- PHỤ KIỆN CỔ (KHĂN / CÀ VẠT / NƠ) -->
    ${pal.neckAccessory || ""}

    <!-- ĐẦU & TAI CHIBI -->
    <circle cx="43" cy="73" r="6.5" fill="#fed7aa" stroke="#d49b72" stroke-width="1.2"/>
    <circle cx="117" cy="73" r="6.5" fill="#fed7aa" stroke="#d49b72" stroke-width="1.2"/>
    <path d="M44 68 C44 41, 116 41, 116 68 C116 93, 98 103, 80 103 C62 103, 44 93, 44 68 Z" fill="#fed7aa" stroke="#d49b72" stroke-width="1.5"/>

    <!-- MÁ HỒNG -->
    <ellipse cx="56" cy="82" rx="6.5" ry="3.5" fill="#fb7185" opacity="0.38"/>
    <ellipse cx="104" cy="82" rx="6.5" ry="3.5" fill="#fb7185" opacity="0.38"/>

    <!-- MẮT CHIBI CÓ ÁNH SÁNG -->
    ${eyeLashes}
    <ellipse cx="64" cy="74" rx="5.5" ry="6.5" fill="#1e293b"/>
    <circle cx="62.2" cy="71.5" r="2.1" fill="#ffffff"/>
    <circle cx="66" cy="76.5" r="1.1" fill="#ffffff"/>

    <ellipse cx="96" cy="74" rx="5.5" ry="6.5" fill="#1e293b"/>
    <circle cx="94.2" cy="71.5" r="2.1" fill="#ffffff"/>
    <circle cx="98" cy="76.5" r="1.1" fill="#ffffff"/>

    <!-- LÔNG MÀY & MIỆNG CƯỜI -->
    <path d="M57 63 Q64 60 70 63" stroke="${pal.hairColor}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    <path d="M90 63 Q96 60 103 63" stroke="${pal.hairColor}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    <path d="M73 86 Q80 93 87 86" stroke="#9a3412" stroke-width="2.3" fill="none" stroke-linecap="round"/>

    <!-- TÓC MÁI -->
    ${frontHair}

    <!-- NÓN / PHỤ KIỆN ĐẦU -->
    ${hat}
  </svg>`;
}

function getHairColor(gender, skinId) {
  if (gender === "female") {
    if (skinId === "christmas") return "#5c2b16";
    if (skinId === "pajama") return "#6b3a22";
    return "#4a2511";
  }
  return "#1e293b";
}

function getBackHair(gender, skinId) {
  const c = getHairColor(gender, skinId);
  if (gender === "male") {
    return `<path d="M40 65 C38 35, 122 35, 120 65 C119 76, 114 82, 112 80 L48 80 C46 82, 41 76, 40 65 Z" fill="${c}"/>`;
  }
  // Nữ: buộc đuôi ngựa năng động cho các bộ thể thao, tóc xõa ngang vai dễ thương cho các bộ thường/ngủ/đồng phục/giáng sinh
  if (skinId === "basketball" || skinId === "football" || skinId === "badminton") {
    return `
      <path d="M112 52 C136 56, 140 88, 124 106 C116 96, 118 76, 108 66 Z" fill="${c}"/>
      <circle cx="115" cy="57" r="5" fill="${skinId === "basketball" ? "#ef4444" : skinId === "football" ? "#14b8a6" : "#a855f7"}"/>
      <path d="M40 66 C38 34, 122 34, 120 66 L116 86 L44 86 Z" fill="${c}"/>
    `;
  }
  return `
    <path d="M36 66 C34 32, 126 32, 124 66 C126 98, 122 122, 110 124 L50 124 C38 122, 34 98, 36 66 Z" fill="${c}"/>
  `;
}

function getFrontHair(gender, skinId) {
  const c = getHairColor(gender, skinId);
  if (gender === "male") {
    return `
      <path d="M41 64 C40 34, 120 34, 119 64 C112 52, 104 49, 98 58 C92 48, 84 47, 78 58 C71 48, 63 49, 57 59 C52 52, 46 54, 41 64 Z" fill="${c}"/>
      <path d="M62 42 Q76 34 92 41" stroke="rgba(255,255,255,0.22)" stroke-width="3" fill="none" stroke-linecap="round"/>
    `;
  }
  const clip =
    skinId === "default" || skinId === "uniform"
      ? `<rect x="98" y="49" width="12" height="4" rx="2" transform="rotate(18 104 51)" fill="${skinId === "uniform" ? "#facc15" : "#fb7185"}"/>`
      : "";
  return `
    <path d="M40 66 C39 34, 121 34, 120 66 C113 54, 106 52, 100 60 C94 50, 86 50, 80 59 C73 50, 65 50, 59 60 C53 52, 47 54, 40 66 Z" fill="${c}"/>
    <path d="M41 64 C39 82, 43 96, 49 102 C47 90, 47 78, 48 66 Z" fill="${c}"/>
    <path d="M119 64 C121 82, 117 96, 111 102 C113 90, 113 78, 112 66 Z" fill="${c}"/>
    <path d="M60 44 Q80 36 100 44" stroke="rgba(255,255,255,0.2)" stroke-width="3" fill="none" stroke-linecap="round"/>
    ${clip}
  `;
}

function getHeadAccessory(gender, skinId) {
  if (skinId === "christmas") {
    return `
      <path d="M43 48 C50 18, 98 10, 119 36 C126 44, 129 52, 124 58 C116 54, 108 42, 96 42 Z" fill="#dc2626" stroke="#991b1b" stroke-width="1.5"/>
      <rect x="40" y="42" width="80" height="13" rx="6.5" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.5"/>
      <circle cx="127" cy="54" r="8.5" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.5"/>
    `;
  }
  if (skinId === "basketball") {
    const band = gender === "female" ? "#ef4444" : "#f97316";
    return `
      <path d="M42 52 Q80 44 118 52 L117 60 Q80 52 43 60 Z" fill="${band}"/>
      <path d="M44 55 Q80 48 116 55" stroke="#ffffff" stroke-width="2" fill="none"/>
    `;
  }
  if (skinId === "pajama") {
    if (gender === "female") {
      return `
        <path d="M52 38 C48 22, 60 18, 66 36 Z" fill="#fbcfe8" stroke="#f472b6" stroke-width="1.5"/>
        <path d="M108 38 C112 22, 100 18, 94 36 Z" fill="#fbcfe8" stroke="#f472b6" stroke-width="1.5"/>
        <rect x="52" y="34" width="56" height="16" rx="8" fill="#f9a8d4" stroke="#ec4899" stroke-width="1.5"/>
        <path d="M64 42 Q69 46 74 42 M86 42 Q91 46 96 42" stroke="#831843" stroke-width="1.8" fill="none" stroke-linecap="round"/>
      `;
    }
    return `
      <rect x="52" y="35" width="56" height="16" rx="8" fill="#60a5fa" stroke="#2563eb" stroke-width="1.5"/>
      <circle cx="67" cy="43" r="2.2" fill="#fef08a"/>
      <circle cx="93" cy="43" r="2.2" fill="#fef08a"/>
      <path d="M77 41 A4 4 0 1 0 83 45 A3 3 0 1 1 77 41 Z" fill="#fef08a"/>
    `;
  }
  return "";
}

function getOutfitLayers(gender, skinId) {
  const hairColor = getHairColor(gender, skinId);

  // 1. SKIN CƠ BẢN: Áo thun thể thao mặc nhà / đi học dễ thương
  if (skinId === "default") {
    if (gender === "male") {
      return {
        hairColor,
        avatarBg: "#dbeafe",
        arms: `
          <path d="M54 109 L36 132 L46 138 L59 122 Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.3"/>
          <path d="M36 132 L31 144 C30 148, 37 151, 41 147 L46 137 Z" fill="#fed7aa"/>
          <path d="M106 109 L124 132 L114 138 L101 122 Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.3"/>
          <path d="M124 132 L129 144 C130 148, 123 151, 119 147 L114 137 Z" fill="#fed7aa"/>
        `,
        legs: `
          <rect x="58" y="148" width="17" height="22" rx="5" fill="#1e3a8a"/>
          <rect x="85" y="148" width="17" height="22" rx="5" fill="#1e3a8a"/>
          <rect x="61" y="168" width="11" height="17" fill="#fed7aa"/>
          <rect x="88" y="168" width="11" height="17" fill="#fed7aa"/>
          <rect x="60" y="179" width="13" height="7" fill="#ffffff"/>
          <rect x="87" y="179" width="13" height="7" fill="#ffffff"/>
          <rect x="55" y="185" width="21" height="12" rx="6" fill="#2563eb"/>
          <rect x="84" y="185" width="21" height="12" rx="6" fill="#2563eb"/>
          <rect x="55" y="193" width="21" height="4" rx="2" fill="#ffffff"/>
          <rect x="84" y="193" width="21" height="4" rx="2" fill="#ffffff"/>
        `,
        torso: `
          <path d="M54 106 Q80 100 106 106 L109 152 L51 152 Z" fill="#38bdf8" stroke="#0284c7" stroke-width="1.5"/>
          <path d="M68 105 Q80 113 92 105" stroke="#ffffff" stroke-width="3.5" fill="none" stroke-linecap="round"/>
          <polygon points="80,120 82.5,126 89,126 83.8,130 85.8,136 80,132.5 74.2,136 76.2,130 71,126 77.5,126" fill="#fef08a"/>
          <rect x="52" y="146" width="56" height="8" rx="3" fill="#1e3a8a"/>
        `
      };
    }
    return {
      hairColor,
      avatarBg: "#fce7f3",
      arms: `
        <path d="M55 109 L37 131 L46 137 L59 122 Z" fill="#ffffff" stroke="#fbcfe8" stroke-width="1.3"/>
        <path d="M37 131 L32 143 C31 147, 38 150, 42 146 L46 136 Z" fill="#fed7aa"/>
        <path d="M105 109 L123 131 L114 137 L101 122 Z" fill="#ffffff" stroke="#fbcfe8" stroke-width="1.3"/>
        <path d="M123 131 L128 143 C129 147, 122 150, 118 146 L114 136 Z" fill="#fed7aa"/>
      `,
      legs: `
        <rect x="61" y="163" width="11" height="22" fill="#fed7aa"/>
        <rect x="88" y="163" width="11" height="22" fill="#fed7aa"/>
        <rect x="60" y="178" width="13" height="8" fill="#ffffff"/>
        <rect x="87" y="178" width="13" height="8" fill="#ffffff"/>
        <rect x="56" y="185" width="20" height="12" rx="6" fill="#f43f5e"/>
        <rect x="84" y="185" width="20" height="12" rx="6" fill="#f43f5e"/>
        <rect x="56" y="193" width="20" height="4" rx="2" fill="#ffffff"/>
        <rect x="84" y="193" width="20" height="4" rx="2" fill="#ffffff"/>
      `,
      torso: `
        <path d="M55 106 Q80 100 105 106 L107 146 L53 146 Z" fill="#fb7185" stroke="#e11d48" stroke-width="1.5"/>
        <path d="M68 105 Q80 113 92 105" stroke="#ffffff" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <path d="M80 133 C72 127, 72 119, 77 120 C79 120.5, 80 123, 80 123 C80 123, 81 120.5, 83 120 C88 119, 88 127, 80 133 Z" fill="#fff1f2"/>
        <path d="M52 145 L108 145 L114 167 L46 167 Z" fill="#334155"/>
        <path d="M47 162 L113 162" stroke="#ffffff" stroke-width="2"/>
      `
    };
  }

  // 2. GIÁNG SINH: Đồ len đỏ trắng & nón Noel
  if (skinId === "christmas") {
    const scarf = `
      <rect x="56" y="99" width="48" height="12" rx="6" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.2"/>
      <path d="M64 99 L64 111 M76 99 L76 111 M88 99 L88 111" stroke="#dc2626" stroke-width="3"/>
      <path d="M90 108 L101 132 L92 136 L83 111 Z" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.2"/>
      <path d="M88 117 L96 114 M91 125 L99 122" stroke="#dc2626" stroke-width="3"/>
    `;
    if (gender === "male") {
      return {
        hairColor,
        avatarBg: "#fee2e2",
        neckAccessory: scarf,
        arms: `
          <path d="M53 108 L31 139 L42 146 L59 124 Z" fill="#dc2626" stroke="#991b1b" stroke-width="1.4"/>
          <rect x="30" y="135" width="13" height="7" rx="3" transform="rotate(34 36 138)" fill="#ffffff"/>
          <circle cx="33" cy="146" r="5.5" fill="#fed7aa"/>
          <path d="M107 108 L129 139 L118 146 L101 124 Z" fill="#dc2626" stroke="#991b1b" stroke-width="1.4"/>
          <rect x="117" y="135" width="13" height="7" rx="3" transform="rotate(-34 124 138)" fill="#ffffff"/>
          <circle cx="127" cy="146" r="5.5" fill="#fed7aa"/>
        `,
        legs: `
          <rect x="58" y="150" width="17" height="36" rx="5" fill="#14532d"/>
          <rect x="85" y="150" width="17" height="36" rx="5" fill="#14532d"/>
          <rect x="55" y="180" width="21" height="6" rx="3" fill="#ffffff"/>
          <rect x="84" y="180" width="21" height="6" rx="3" fill="#ffffff"/>
          <rect x="54" y="185" width="22" height="12" rx="6" fill="#78350f"/>
          <rect x="84" y="185" width="22" height="12" rx="6" fill="#78350f"/>
        `,
        torso: `
          <path d="M52 106 L108 106 L110 153 L50 153 Z" fill="#dc2626" stroke="#991b1b" stroke-width="1.5"/>
          <path d="M52 126 L58 120 L64 126 L70 120 L76 126 L82 120 L88 126 L94 120 L100 126 L108 120" stroke="#ffffff" stroke-width="2.5" fill="none"/>
          <circle cx="64" cy="136" r="2.2" fill="#ffffff"/><circle cx="80" cy="136" r="2.2" fill="#ffffff"/><circle cx="96" cy="136" r="2.2" fill="#ffffff"/>
          <rect x="50" y="146" width="60" height="8" rx="4" fill="#ffffff"/>
        `
      };
    }
    return {
      hairColor,
      avatarBg: "#fee2e2",
      neckAccessory: scarf,
      arms: `
        <path d="M54 108 L32 138 L42 145 L59 124 Z" fill="#dc2626" stroke="#991b1b" stroke-width="1.4"/>
        <rect x="31" y="135" width="12" height="7" rx="3" transform="rotate(34 37 138)" fill="#ffffff"/>
        <circle cx="34" cy="146" r="5.3" fill="#fed7aa"/>
        <path d="M106 108 L128 138 L118 145 L101 124 Z" fill="#dc2626" stroke="#991b1b" stroke-width="1.4"/>
        <rect x="117" y="135" width="12" height="7" rx="3" transform="rotate(-34 123 138)" fill="#ffffff"/>
        <circle cx="126" cy="146" r="5.3" fill="#fed7aa"/>
      `,
      legs: `
        <rect x="61" y="166" width="11" height="19" fill="#ffffff"/>
        <rect x="88" y="166" width="11" height="19" fill="#ffffff"/>
        <path d="M61 171 H72 M61 177 H72 M88 171 H99 M88 177 H99" stroke="#dc2626" stroke-width="2.5"/>
        <rect x="56" y="180" width="20" height="6" rx="3" fill="#ffffff"/>
        <rect x="84" y="180" width="20" height="6" rx="3" fill="#ffffff"/>
        <rect x="55" y="185" width="21" height="12" rx="6" fill="#78350f"/>
        <rect x="84" y="185" width="21" height="12" rx="6" fill="#78350f"/>
      `,
      torso: `
        <path d="M54 106 L106 106 L116 167 L44 167 Z" fill="#dc2626" stroke="#991b1b" stroke-width="1.5"/>
        <path d="M52 132 L59 125 L66 132 L73 125 L80 132 L87 125 L94 132 L101 125 L108 132" stroke="#ffffff" stroke-width="2.5" fill="none"/>
        <circle cx="65" cy="146" r="2.4" fill="#ffffff"/><circle cx="80" cy="146" r="2.4" fill="#ffffff"/><circle cx="95" cy="146" r="2.4" fill="#ffffff"/>
        <rect x="43" y="161" width="74" height="9" rx="4.5" fill="#ffffff"/>
      `
    };
  }

  // 3. BÓNG RỔ (#10)
  if (skinId === "basketball") {
    const main = gender === "female" ? "#ef4444" : "#f97316";
    const dark = gender === "female" ? "#b91c1c" : "#c2410c";
    return {
      hairColor,
      avatarBg: "#ffedd5",
      arms: `
        <path d="M55 110 L34 142 C32 146, 39 150, 43 146 L59 124 Z" fill="#fed7aa"/>
        <rect x="36" y="133" width="11" height="6" rx="2" transform="rotate(34 41 136)" fill="#ffffff" stroke="${main}" stroke-width="1.2"/>
        <path d="M105 110 L126 142 C128 146, 121 150, 117 146 L101 124 Z" fill="#fed7aa"/>
        <rect x="113" y="133" width="11" height="6" rx="2" transform="rotate(-34 118 136)" fill="#ffffff" stroke="${main}" stroke-width="1.2"/>
      `,
      legs: `
        <rect x="56" y="148" width="19" height="24" rx="4" fill="${main}" stroke="${dark}" stroke-width="1.2"/>
        <rect x="85" y="148" width="19" height="24" rx="4" fill="${main}" stroke="${dark}" stroke-width="1.2"/>
        <line x1="59" y1="149" x2="59" y2="171" stroke="#ffffff" stroke-width="2.5"/>
        <line x1="101" y1="149" x2="101" y2="171" stroke="#ffffff" stroke-width="2.5"/>
        <rect x="61" y="172" width="11" height="12" fill="#fed7aa"/>
        <rect x="88" y="172" width="11" height="12" fill="#fed7aa"/>
        <rect x="59" y="178" width="14" height="8" fill="#ffffff"/>
        <rect x="87" y="178" width="14" height="8" fill="#ffffff"/>
        <rect x="54" y="183" width="22" height="14" rx="5" fill="#1e293b"/>
        <rect x="84" y="183" width="22" height="14" rx="5" fill="#1e293b"/>
        <rect x="54" y="192" width="22" height="5" rx="2" fill="${main}"/>
        <rect x="84" y="192" width="22" height="5" rx="2" fill="${main}"/>
      `,
      torso: `
        <path d="M57 105 L103 105 L107 150 L53 150 Z" fill="${main}" stroke="${dark}" stroke-width="1.5"/>
        <path d="M67 105 Q80 116 93 105" stroke="#ffffff" stroke-width="3.5" fill="none"/>
        <text x="80" y="136" text-anchor="middle" font-size="18" font-weight="900" fill="#ffffff" font-family="sans-serif">10</text>
      `
    };
  }

  // 4. ĐỒNG PHỤC SƠ MI QUẦN TÂY (Nam & Nữ riêng)
  if (skinId === "uniform") {
    const tie =
      gender === "male"
        ? `<polygon points="77,106 83,106 84,132 80,138 76,132" fill="#1e3a8a"/>
           <polygon points="75,105 85,105 82,111 78,111" fill="#dc2626"/>`
        : `<polygon points="80,111 67,104 69,117" fill="#dc2626"/>
           <polygon points="80,111 93,104 91,117" fill="#dc2626"/>
           <circle cx="80" cy="111" r="4" fill="#991b1b"/>`;
    return {
      hairColor,
      avatarBg: "#e0e7ff",
      neckAccessory: tie,
      arms: `
        <path d="M54 108 L34 139 L43 145 L59 123 Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4"/>
        <circle cx="35" cy="145" r="5.2" fill="#fed7aa"/>
        <path d="M106 108 L126 139 L117 145 L101 123 Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4"/>
        <circle cx="125" cy="145" r="5.2" fill="#fed7aa"/>
      `,
      legs: `
        <rect x="57" y="148" width="18" height="39" rx="4" fill="#1e293b"/>
        <rect x="85" y="148" width="18" height="39" rx="4" fill="#1e293b"/>
        <rect x="55" y="185" width="21" height="12" rx="6" fill="#0f172a"/>
        <rect x="84" y="185" width="21" height="12" rx="6" fill="#0f172a"/>
        ${gender === "female" ? `<rect x="59" y="187" width="12" height="2.5" rx="1" fill="#e2e8f0"/><rect x="89" y="187" width="12" height="2.5" rx="1" fill="#e2e8f0"/>` : ""}
      `,
      torso: `
        <path d="M54 106 L106 106 L108 148 L52 148 Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
        <polygon points="68,105 80,114 73,103" fill="#e2e8f0"/>
        <polygon points="92,105 80,114 87,103" fill="#e2e8f0"/>
        <rect x="90" y="121" width="9" height="8" rx="1.5" fill="#eff6ff" stroke="#93c5fd" stroke-width="1"/>
        <rect x="52" y="144" width="56" height="7" rx="2" fill="#0f172a"/>
        <rect x="76" y="144.5" width="8" height="6" rx="1.5" fill="#facc15"/>
      `
    };
  }

  // 5. ĐỒ ĐÁ BANH (#9)
  if (skinId === "football") {
    const main = gender === "female" ? "#0d9488" : "#2563eb";
    const dark = gender === "female" ? "#115e59" : "#1e40af";
    return {
      hairColor,
      avatarBg: "#dcfce7",
      arms: `
        <path d="M54 109 L36 130 L46 136 L59 122 Z" fill="${main}" stroke="${dark}" stroke-width="1.3"/>
        <path d="M36 130 L31 143 C30 147, 37 150, 41 146 L46 136 Z" fill="#fed7aa"/>
        <path d="M106 109 L124 130 L114 136 L101 122 Z" fill="${main}" stroke="${dark}" stroke-width="1.3"/>
        <path d="M124 130 L129 143 C130 147, 123 150, 119 146 L114 136 Z" fill="#fed7aa"/>
      `,
      legs: `
        <rect x="57" y="148" width="18" height="22" rx="4" fill="${dark}"/>
        <rect x="85" y="148" width="18" height="22" rx="4" fill="${dark}"/>
        <rect x="61" y="169" width="11" height="7" fill="#fed7aa"/>
        <rect x="88" y="169" width="11" height="7" fill="#fed7aa"/>
        <rect x="60" y="174" width="13" height="12" fill="${main}"/>
        <rect x="87" y="174" width="13" height="12" fill="${main}"/>
        <path d="M60 177 H73 M87 177 H100" stroke="#ffffff" stroke-width="2.5"/>
        <rect x="55" y="185" width="21" height="11" rx="5" fill="#0f172a"/>
        <rect x="84" y="185" width="21" height="11" rx="5" fill="#0f172a"/>
        <path d="M58 196 V199 M65 196 V199 M72 196 V199 M88 196 V199 M95 196 V199 M102 196 V199" stroke="#84cc16" stroke-width="2.5" stroke-linecap="round"/>
      `,
      torso: `
        <path d="M54 106 L106 106 L108 150 L52 150 Z" fill="${main}" stroke="${dark}" stroke-width="1.5"/>
        <rect x="63" y="106" width="8" height="44" fill="#ffffff" opacity="0.88"/>
        <rect x="89" y="106" width="8" height="44" fill="#ffffff" opacity="0.88"/>
        <circle cx="80" cy="129" r="10" fill="${dark}"/>
        <text x="80" y="135" text-anchor="middle" font-size="14" font-weight="900" fill="#fef08a" font-family="sans-serif">9</text>
      `
    };
  }

  // 6. ĐỒ CẦU LÔNG
  if (skinId === "badminton") {
    const main = gender === "female" ? "#a855f7" : "#06b6d4";
    const dark = gender === "female" ? "#7e22ce" : "#0e7490";
    return {
      hairColor,
      avatarBg: "#f3e8ff",
      arms: `
        <path d="M54 109 L36 130 L45 136 L59 122 Z" fill="${main}" stroke="${dark}" stroke-width="1.2"/>
        <path d="M36 130 L31 143 C30 147, 37 150, 41 146 L45 136 Z" fill="#fed7aa"/>
        <path d="M106 109 L124 130 L115 136 L101 122 Z" fill="${main}" stroke="${dark}" stroke-width="1.2"/>
        <path d="M124 130 L129 143 C130 147, 123 150, 119 146 L115 136 Z" fill="#fed7aa"/>
        <rect x="115" y="135" width="10" height="5" rx="2" transform="rotate(-32 120 137)" fill="${main}"/>
      `,
      legs: `
        ${
          gender === "female"
            ? `<rect x="61" y="164" width="11" height="21" fill="#fed7aa"/>
               <rect x="88" y="164" width="11" height="21" fill="#fed7aa"/>`
            : `<rect x="57" y="148" width="18" height="22" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2"/>
               <rect x="85" y="148" width="18" height="22" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.2"/>
               <rect x="61" y="170" width="11" height="15" fill="#fed7aa"/>
               <rect x="88" y="170" width="11" height="15" fill="#fed7aa"/>`
        }
        <rect x="60" y="179" width="13" height="7" fill="#ffffff"/>
        <rect x="87" y="179" width="13" height="7" fill="#ffffff"/>
        <rect x="55" y="185" width="21" height="12" rx="6" fill="#ffffff" stroke="${dark}" stroke-width="1.5"/>
        <rect x="84" y="185" width="21" height="12" rx="6" fill="#ffffff" stroke="${dark}" stroke-width="1.5"/>
        <rect x="56" y="192" width="19" height="4" rx="2" fill="${main}"/>
        <rect x="85" y="192" width="19" height="4" rx="2" fill="${main}"/>
      `,
      torso: `
        <path d="M54 106 L106 106 L108 148 L52 148 Z" fill="#ffffff" stroke="${dark}" stroke-width="1.4"/>
        <polygon points="54,106 106,106 107,130 53,120" fill="${main}"/>
        <polygon points="53,126 107,136 107,144 53,134" fill="#fde047" opacity="0.85"/>
        <polygon points="70,104 80,114 90,104" fill="#ffffff" stroke="${dark}" stroke-width="1.2"/>
        ${
          gender === "female"
            ? `<path d="M52 146 L108 146 L115 167 L45 167 Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.4"/>
               <path d="M62 146 L59 167 M74 146 L73 167 M86 146 L87 167 M98 146 L101 167" stroke="#e2e8f0" stroke-width="1.5"/>`
            : ""
        }
      `
    };
  }

  // 7. ĐỒ BỘ NGỦ DỄ THƯƠNG (Pajama)
  const pjMain = gender === "female" ? "#fbcfe8" : "#bfdbfe";
  const pjStroke = gender === "female" ? "#f472b6" : "#60a5fa";
  const slipper = gender === "female" ? "#f472b6" : "#b45309";
  return {
    hairColor,
    avatarBg: gender === "female" ? "#fdf2f8" : "#eff6ff",
    arms: `
      <path d="M54 108 L33 139 L43 145 L59 124 Z" fill="${pjMain}" stroke="${pjStroke}" stroke-width="1.4"/>
      <circle cx="35" cy="145" r="5.2" fill="#fed7aa"/>
      <path d="M106 108 L127 139 L117 145 L101 124 Z" fill="${pjMain}" stroke="${pjStroke}" stroke-width="1.4"/>
      <circle cx="125" cy="145" r="5.2" fill="#fed7aa"/>
    `,
    legs: `
      <rect x="56" y="148" width="19" height="38" rx="6" fill="${pjMain}" stroke="${pjStroke}" stroke-width="1.4"/>
      <rect x="85" y="148" width="19" height="38" rx="6" fill="${pjMain}" stroke="${pjStroke}" stroke-width="1.4"/>
      <circle cx="65" cy="162" r="2.2" fill="#ffffff"/><circle cx="95" cy="172" r="2.2" fill="#ffffff"/>
      <rect x="54" y="185" width="22" height="12" rx="6" fill="${slipper}"/>
      <rect x="84" y="185" width="22" height="12" rx="6" fill="${slipper}"/>
      <circle cx="62" cy="189" r="2.3" fill="#ffffff"/><circle cx="92" cy="189" r="2.3" fill="#ffffff"/>
    `,
    torso: `
      <path d="M52 106 L108 106 L110 151 L50 151 Z" fill="${pjMain}" stroke="${pjStroke}" stroke-width="1.5"/>
      <path d="M68 106 L80 117 L92 106" fill="#ffffff" stroke="${pjStroke}" stroke-width="1.3"/>
      <line x1="80" y1="117" x2="80" y2="151" stroke="#ffffff" stroke-width="2"/>
      <circle cx="80" cy="126" r="2" fill="${pjStroke}"/>
      <circle cx="80" cy="136" r="2" fill="${pjStroke}"/>
      <circle cx="80" cy="145" r="2" fill="${pjStroke}"/>
      <circle cx="64" cy="126" r="2.5" fill="#fef08a"/>
      <circle cx="96" cy="134" r="2.5" fill="#ffffff"/>
      <circle cx="66" cy="141" r="2" fill="#ffffff"/>
    `
  };
}
