// js/core.js — состояние чертежа, лист, примитивы
export const PAPERS = {
  A4P: { w: 210, h: 297, name: "А4" },
  A4L: { w: 297, h: 210, name: "А4" },
  A3P: { w: 297, h: 420, name: "А3" },
  A3L: { w: 420, h: 297, name: "А3" }
};

export const FRAME = { left: 20, top: 5, right: 5, bottom: 5 };

export const state = {
  paper: "A4P",
  primitives: [],
  showStamp: true,
  showGrid: true,
  stamp: {
    width: 185, height: 55,
    fields: {
      designation: "",
      title: "",
      material: "",
      organization: "",
      author:   { name: "", date: "" },
      checker:  { name: "", date: "" },
      tcontrol: { name: "", date: "" },
      ncontrol: { name: "", date: "" },
      approver: { name: "", date: "" }
    }
  }
};

let nextId = 1;
export function newId() { return "p" + (nextId++); }

export function el(tag, attrs = {}) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, v);
  }
  return node;
}

export function renderSheet(paperKey) {
  if (paperKey) state.paper = paperKey;
  const { w, h } = PAPERS[state.paper];
  const svg = document.getElementById("sheet");
  if (!svg) return;

  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.setAttribute("width", w * 3);
  svg.setAttribute("height", h * 3);
  svg.innerHTML = "";

   // 1. ДОБАВЛЯЕМ ОПРЕДЕЛЕНИЯ ДЛЯ СТРЕЛОЧЕК (размеров)
  const defs = el("defs");
  
  // Стрелка для начала (смотрит влево)
  const markerStart = el("marker", {
    id: "arrow-start", markerWidth: "4", markerHeight: "4", 
    refX: "0", refY: "2", orient: "auto", markerUnits: "userSpaceOnUse"
  });
  markerStart.appendChild(el("path", { d: "M4,0 L0,2 L4,4 Z", fill: "#06c" })); // Кончик влево
  defs.appendChild(markerStart);

  // Стрелка для конца (смотрит вправо)
  const markerEnd = el("marker", {
    id: "arrow-end", markerWidth: "4", markerHeight: "4", 
    refX: "4", refY: "2", orient: "auto", markerUnits: "userSpaceOnUse"
  });
  markerEnd.appendChild(el("path", { d: "M0,0 L4,2 L0,4 Z", fill: "#06c" })); // Кончик вправо
  defs.appendChild(markerEnd);

  svg.appendChild(defs);

  // 2. Лист
  svg.appendChild(el("rect", { x: 0, y: 0, width: w, height: h, fill: "#fff" }));

  // 3. Рамка по ГОСТ
  svg.appendChild(el("rect", {
    x: FRAME.left, y: FRAME.top,
    width: w - FRAME.left - FRAME.right,
    height: h - FRAME.top - FRAME.bottom,
    fill: "none", stroke: "#000", "stroke-width": 0.7
  }));

  // 3.5. Сетка (шаг 5 мм)
  if (state.showGrid) {
    const gridG = el("g", { stroke: "#e0e0e0", "stroke-width": 0.2 });
    const step = 5; // Шаг сетки в мм
    
    // Вертикальные линии
    for (let x = FRAME.left; x <= w - FRAME.right; x += step) {
      gridG.appendChild(el("line", { x1: x, y1: FRAME.top, x2: x, y2: h - FRAME.bottom }));
    }
    // Горизонтальные линии
    for (let y = FRAME.top; y <= h - FRAME.bottom; y += step) {
      gridG.appendChild(el("line", { x1: FRAME.left, y1: y, x2: w - FRAME.right, y2: y }));
    }
    svg.appendChild(gridG);
  }

  // 4. Слой примитивов
const g = el("g", { id: "primitives" });
svg.appendChild(g);

for (const p of state.primitives) {
  const node = primitiveToSvg(p);
  if (!node) continue;
  
  // --- ЗОНА ЗАХВАТА (HIT AREA) ---
  // Создаем невидимую копию элемента с толстым контуром
      let hit;
    // Если это дуга, создаем для неё невидимый круг вокруг центра
    if (p.type === "arc") {
      hit = el("circle", { 
        cx: p.cx, cy: p.cy, r: p.r + 5, 
        fill: "none", stroke: "rgba(0,0,0,0.001)", "stroke-width": "12" 
      });
    } else {
      // Для остальных фигур — стандартный толстый контур-клон
      hit = node.cloneNode(true);
      hit.setAttribute("stroke", "rgba(0,0,0,0.001)");
      hit.setAttribute("stroke-width", "8");
      hit.setAttribute("fill", "rgba(0,0,0,0.001)");
    }
    
    hit.setAttribute("pointer-events", "all");
    hit.removeAttribute("data-id");
  
  // Оборачиваем видимый элемент и зону захвата в одну группу
  const wrap = el("g", { "data-id": p.id });
  node.removeAttribute("data-id");
  wrap.appendChild(node);
  wrap.appendChild(hit);
  
  g.appendChild(wrap);
}

  // 5. Штамп
  if (state.showStamp && window.__renderStamp) {
    window.__renderStamp(svg);
  }

  return svg;
}

export function primitiveToSvg(p) {
  const strokeMap = {
    outline: "#000",
    hole: "#000",
    slot: "#000",
    fillet: "#000",
    chamfer: "#000",
    centerline: "#c00",
    dimension: "#06c",
    other: "#000"
  };
  const stroke = strokeMap[p.role] || "#000";
  const dash = p.role === "centerline" ? "6 2 1 2" : undefined;
  const sw = p.role === "outline" ? 0.5 : (p.role === "dimension" ? 0.2 : 0.35);

  let node;
  switch (p.type) {
    case "line":
      node = el("line", { x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2 });
      break;
    case "circle":
      node = el("circle", { cx: p.cx, cy: p.cy, r: p.r, fill: "none" });
      break;
        case "rect":
      node = el("rect", { x: p.x, y: p.y, width: p.w, height: p.h, fill: p.fill || "none" });
      break;
    case "polygon":
      const pointsStr = p.points.map(pt => pt.join(",")).join(" ");
      node = el("polygon", { points: pointsStr, fill: p.fill || "none" });
      break;
    case "arc":
      node = el("path", { d: arcPath(p), fill: "none" });
      break;
    case "dimension":
      const dx = p.x2 - p.x1;
      const dy = p.y2 - p.y1;
      const angle = Math.atan2(dy, dx);
      
      // Переводим угол в градусы и ограничиваем, чтобы текст не был вверх ногами
      let deg = angle * 180 / Math.PI;
      if (deg > 90 || deg < -90) deg += 180;

      // Сдвигаем текст перпендикулярно линии (на 2.5 мм)
      const textX = (p.x1 + p.x2) / 2 - Math.sin(angle) * 2.5;
      const textY = (p.y1 + p.y2) / 2 + Math.cos(angle) * 2.5;

  // Сама размерная линия
      node = el("line", { 
        x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2, 
        "marker-start": "url(#arrow-start)", // <--- Новая стрелка
        "marker-end": "url(#arrow-end)"      // <--- Новая стрелка
      });
      
      // Белая подложка под текст (чтобы линия не перечеркивала цифры)
      const bg = el("rect", {
        x: textX - 5, y: textY - 4, width: 10, height: 4.5,
        fill: "#fff", rx: 1
      });

      // Текст размера (с поворотом)
      const text = el("text", {
        x: textX, 
        y: textY,
        "font-size": 3.5, 
        "font-family": "Arial", 
        "text-anchor": "middle",
        "dominant-baseline": "middle",
        fill: "#06c", 
        "font-weight": "bold",
        transform: `rotate(${deg}, ${textX}, ${textY})`
      });
      text.textContent = p.text;
      
      const group = el("g");
      group.appendChild(node);
      group.appendChild(bg);   // Сначала подложка
      group.appendChild(text); // Потом текст
      return group;

    case "text":
      node = el("text", {
        x: p.x, y: p.y, "font-size": p.size || 3,
        "font-family": "Arial, sans-serif",
        "text-anchor": p.anchor || "start"
      });
      node.textContent = p.text;
      break;
  }
  if (node) {
    if (p.type !== "text") {
      node.setAttribute("stroke", stroke);
      node.setAttribute("stroke-width", sw);
      if (dash) node.setAttribute("stroke-dasharray", dash);
    } else {
      node.setAttribute("fill", stroke);
    }
    if (p.id) node.dataset.id = p.id;
  }
  return node;
}

function arcPath(p) {
  const a1 = p.startAngle * Math.PI / 180;
  const a2 = p.endAngle * Math.PI / 180;
  const x1 = p.cx + p.r * Math.cos(a1);
  const y1 = p.cy + p.r * Math.sin(a1);
  const x2 = p.cx + p.r * Math.cos(a2);
  const y2 = p.cy + p.r * Math.sin(a2);
  const large = Math.abs(p.endAngle - p.startAngle) > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${p.r} ${p.r} 0 ${large} 1 ${x2} ${y2}`;
}

export function addPrimitive(p) {
  p.id = p.id || newId();
  state.primitives.push(p);
  return p;
}

export function removePrimitive(id) {
  state.primitives = state.primitives.filter(p => p.id !== id);
}

export function undo() {
  state.primitives.pop();
}

export function clearAll() {
  state.primitives = [];
}