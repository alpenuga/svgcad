// js/interact.js — перетаскивание примитивов и редактирование
import { state, renderSheet } from "./core.js";

let isDragging = false;
let isDrawing = false;
let isDrawMode = false;
let selectedPrim = null;
let startX = 0;
let startY = 0;
let initialCoords = {};
let activePointerId = null;
let lastTap = 0;
let drawStart = null;
let drawTemp = null;
let isDimMode = false;
let dimStartPoint = null;

// 1. Функция карандаша
export function setDrawMode(mode) {
  isDrawMode = mode; 
  if (isDrawMode && drawTemp) { 
    state.primitives.pop(); 
    drawTemp = null; 
  }
  renderSheet(state.paper);
}

// 2. Потом функция размера (она может безопасно вызывать setDrawMode)
export function setDimMode(mode) {
  isDimMode = mode;
  dimStartPoint = null;
  if (isDimMode) setDrawMode(false); // Выключаем карандаш, если он был включен
  renderSheet(state.paper);
}

// --- Функция редактирования (вызывается по двойному клику) ---
function editPrimitive(prim) {
  if (prim.type === "line" || prim.type === "dimension") {
    const len = Math.sqrt(Math.pow(prim.x2 - prim.x1, 2) + Math.pow(prim.y2 - prim.y1, 2)).toFixed(1);
    const newLen = prompt("Длина линии (мм):", len);
    if (newLen && !isNaN(newLen)) {
      const angle = Math.atan2(prim.y2 - prim.y1, prim.x2 - prim.x1);
      prim.x2 = prim.x1 + parseFloat(newLen) * Math.cos(angle);
      prim.y2 = prim.y1 + parseFloat(newLen) * Math.sin(angle);
      if (prim.text !== undefined) prim.text = newLen;
    }
  } else if (prim.type === "rect") {
    const w = prompt("Ширина (мм):", prim.w);
    if (w && !isNaN(w)) prim.w = parseFloat(w);
    const h = prompt("Высота (мм):", prim.h);
    if (h && !isNaN(h)) prim.h = parseFloat(h);
  } else if (prim.type === "circle") {
    const r = prompt("Радиус (мм):", prim.r);
    if (r && !isNaN(r)) prim.r = parseFloat(r);
  } else if (prim.type === "arc") {
    const r = prompt("Радиус дуги (мм):", prim.r);
    if (r && !isNaN(r)) prim.r = parseFloat(r);
  }
  renderSheet(state.paper);
}

// Поиск ближайшей вершины (угла) на чертеже
function findNearestVertex(pos) {
  let nearest = null;
  let minDist = 10; // Радиус захвата (10 мм)

  for (const p of state.primitives) {
    let points = [];
    if (p.type === "line" || p.type === "dimension") {
      points.push([p.x1, p.y1], [p.x2, p.y2]);
    } else if (p.type === "rect") {
      points.push([p.x, p.y], [p.x + p.w, p.y], [p.x, p.y + p.h], [p.x + p.w, p.y + p.h]);
    } else if (p.type === "polygon") {
      points = points.concat(p.points);
    }
    
    for (const pt of points) {
      const dist = Math.hypot(pos.x - pt[0], pos.y - pt[1]);
      if (dist < minDist) {
        minDist = dist;
        nearest = { x: pt[0], y: pt[1] };
      }
    }
  }
  // Если не нашли угол, прилипаем к сетке 5мм
  if (!nearest) {
    return { 
      x: Math.round(pos.x / 5) * 5, 
      y: Math.round(pos.y / 5) * 5 
    };
  }
  return nearest;
}

// --- Основная инициализация ---
export function initInteractivity() {
  const svg = document.getElementById("sheet");
  if (!svg) return;
  
  svg.style.touchAction = "none";
  if (svg.dataset.interactive === "true") return;
  svg.dataset.interactive = "true";

  // Конвертация координат пальца в миллиметры листа
  function getMousePos(evt) {
    const rect = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    return {
      x: (evt.clientX - rect.left) * (vb.width / rect.width),
      y: (evt.clientY - rect.top) * (vb.height / rect.height)
    };
  }

  // 1. Нажатие (рисование / выбор / редактирование / перетаскивание)
    svg.addEventListener("pointerdown", (e) => {
    // --- РЕЖИМ АВТОМАТИЧЕСКОГО РАЗМЕРА ---
    if (isDimMode) {
      e.preventDefault();
      const pos = getMousePos(e);
      const snapPoint = findNearestVertex(pos);

      if (!dimStartPoint) {
        // Первый клик — запомнили начало
        dimStartPoint = snapPoint;
        alert("Точка 1 выбрана. Теперь нажмите на второй угол.");
      } else {
        // Второй клик — рисуем размер
        const x1 = dimStartPoint.x;
        const y1 = dimStartPoint.y;
        const x2 = snapPoint.x;
        const y2 = snapPoint.y;
        
        // Считаем длину
        const length = Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2)).toFixed(1);

        // Добавляем размерную линию
        state.primitives.push({
          id: "p" + Date.now(),
          type: "dimension",
          role: "dimension",
          x1, y1, x2, y2,
          text: length
        });

        dimStartPoint = null;
        isDimMode = false; // Выключаем режим после построения
        setDimMode(false); // Сбрасываем кнопку
        
        // Возвращаем кнопку в исходное состояние
        const btnDim = document.getElementById("addDim");
        if (btnDim) {
          btnDim.style.background = "";
          btnDim.style.color = "";
        }

        renderSheet(state.paper);
      }
      return;
    }
    
    // --- ЕСЛИ ВКЛЮЧЕН КАРАНДАШ ---
    if (isDrawMode && !e.target.closest("[data-id]")) {
      e.preventDefault();
      const pos = getMousePos(e);
      
      const snapX = Math.round(pos.x / 5) * 5;
      const snapY = Math.round(pos.y / 5) * 5;

      isDrawing = true;
      drawStart = { x: snapX, y: snapY };
      
      drawTemp = { type: "line", role: "outline", x1: snapX, y1: snapY, x2: snapX, y2: snapY, id: "temp" };
      state.primitives.push(drawTemp);
      return; 
    }

    // --- ЕСЛИ КАРАНДАШ ВЫКЛЮЧЕН ИЛИ НАЖАЛИ НА ЛИНИЮ ---
    const target = e.target.closest("[data-id]");
    if (!target) return;

    const now = Date.now();
    if (now - lastTap < 300) {
      // Двойной клик
      e.preventDefault();
      const id = target.dataset.id;
      const prim = state.primitives.find(p => p.id === id);
      if (prim) editPrimitive(prim);
      lastTap = 0;
      return;
    }
    lastTap = now;

    // Перетаскивание
    e.preventDefault();
    const id = target.dataset.id;
    selectedPrim = state.primitives.find(p => p.id === id);
    if (!selectedPrim) return;
    
    isDragging = true;
    activePointerId = e.pointerId;
    
    const pos = getMousePos(e);
    startX = pos.x;
    startY = pos.y;

    initialCoords = JSON.parse(JSON.stringify(selectedPrim));
    svg.setPointerCapture(e.pointerId);
  });

  // 2. Движение
  svg.addEventListener("pointermove", (e) => {
    // Рисование
    if (isDrawMode && isDrawing && drawTemp) {
      e.preventDefault();
      const pos = getMousePos(e);
      
      const snapX = Math.round(pos.x / 5) * 5;
      const snapY = Math.round(pos.y / 5) * 5;
      
      drawTemp.x2 = snapX;
      drawTemp.y2 = snapY;
      renderSheet(state.paper);
      return; 
    }

    // Перетаскивание
    if (!isDragging || !selectedPrim || e.pointerId !== activePointerId) return;
    e.preventDefault();

    const pos = getMousePos(e);
    const dx = pos.x - startX;
    const dy = pos.y - startY;

    if (selectedPrim.type === "line" || selectedPrim.type === "dimension") {
      selectedPrim.x1 = initialCoords.x1 + dx;
      selectedPrim.y1 = initialCoords.y1 + dy;
      selectedPrim.x2 = initialCoords.x2 + dx;
      selectedPrim.y2 = initialCoords.y2 + dy;
    } 
    else if (selectedPrim.type === "rect") {
      selectedPrim.x = initialCoords.x + dx;
      selectedPrim.y = initialCoords.y + dy;
    } 
    else if (selectedPrim.type === "arc") {
      selectedPrim.cx = initialCoords.cx + dx;
      selectedPrim.cy = initialCoords.cy + dy;
    }
    else if (selectedPrim.type === "circle") {
      selectedPrim.cx = initialCoords.cx + dx;
      selectedPrim.cy = initialCoords.cy + dy;
    }
    else if (selectedPrim.type === "polygon") {
      selectedPrim.points = initialCoords.points.map(pt => [pt[0] + dx, pt[1] + dy]);
    }

    renderSheet(state.paper);
  });

  // 3. Отпускание (Завершение)
  const endAction = (e) => {
    if (isDrawMode && isDrawing) {
      isDrawing = false;
      if (drawTemp) {
        state.primitives = state.primitives.filter(p => p.id !== "temp");
        
        if (drawTemp.x1 !== drawTemp.x2 || drawTemp.y1 !== drawTemp.y2) {
          drawTemp.id = "p" + Date.now();
          state.primitives.push(drawTemp);
        }
        drawTemp = null;
      }
      renderSheet(state.paper);
      return;
    }

    if (e.pointerId !== activePointerId) return;
    isDragging = false;
    selectedPrim = null;
    activePointerId = null;
    renderSheet(state.paper);
  };

  svg.addEventListener("pointerup", endAction);
  svg.addEventListener("pointercancel", endAction);
}