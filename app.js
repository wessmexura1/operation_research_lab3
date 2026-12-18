"use strict";
const $ = (id) => document.getElementById(id);
const fmt = (v) => (typeof v === "number" ? Number(v.toPrecision(8)).toString() : v);
const vec = (x) => "(" + x.map(fmt).join("; ") + ")";
let last, data;
function vector(text) {
    const parts = text.trim().split(/\s*;\s*|\s+/);
    if (parts.some((v) => !v || !Number.isFinite(Number(v.replace(",", ".")))))
        throw Error("Введіть координати та кроки через крапку з комою.");
    return parts.map((v) => Number(v.replace(",", ".")));
}
function table(el, headers, rows) {
    el.replaceChildren();
    const head = el.createTHead().insertRow();
    for (const title of headers) {
        const th = document.createElement("th");
        th.scope = "col";
        th.textContent = title;
        head.append(th);
    }
    const body = el.createTBody();
    for (const row of rows) {
        const tr = body.insertRow();
        row.forEach((value, i) => {
            const td = document.createElement(i ? "td" : "th");
            if (!i) td.scope = "row";
            td.textContent = fmt(value);
            tr.append(td);
        });
    }
}
function node(svg, tag, attrs, text) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    if (text !== undefined) el.textContent = text;
    svg.append(el);
    return el;
}
function frame(svg, left = 56) {
    const w = Math.max(240, svg.clientWidth),
        h = Math.max(180, svg.clientHeight);
    svg.replaceChildren();
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    return { w, h, l: left, r: w - 16, t: 20, b: h - 32 };
}
function grid(svg, box, min, max) {
    for (let i = 0; i <= 4; i++) {
        const y = box.b - ((box.b - box.t) * i) / 4;
        node(svg, "line", { x1: box.l, x2: box.r, y1: y, y2: y, class: "grid" });
        node(
            svg,
            "text",
            { x: box.l - 8, y: y + 4, "text-anchor": "end" },
            Number((min + ((max - min) * i) / 4).toPrecision(3)),
        );
    }
}
function drawConvergence() {
    if (!last) return;
    const svg = $("convergence"),
        box = frame(svg);
    const vals = [last.initial, ...last.rows.map((t) => t.y)];
    const min = Math.min(...vals),
        max = Math.max(...vals);
    const lo = min === max ? min - Math.max(1, Math.abs(min) * 0.1) : min;
    const hi = min === max ? max + Math.max(1, Math.abs(max) * 0.1) : max;
    if (!Number.isFinite(hi - lo)) return;
    const X = (i) => box.l + ((box.r - box.l) * i) / Math.max(1, vals.length - 1);
    const Y = (v) => box.b - ((box.b - box.t) * (v - lo)) / (hi - lo);
    grid(svg, box, lo, hi);
    node(svg, "polyline", { points: vals.map((v, i) => `${X(i)},${Y(v)}`).join(" "), class: "curve" });
    vals.forEach((v, i) => {
        if (vals.length <= 45 || i === 0 || i === vals.length - 1) {
            const p = node(svg, "circle", { cx: X(i), cy: Y(v), r: 3.5, class: "point" });
            node(p, "title", {}, `k=${i}; f=${fmt(v)}`);
        }
    });
    const ticks = [...new Set(Array.from({ length: 6 }, (_, i) => Math.round((i * (vals.length - 1)) / 5)))];
    ticks.forEach((i) => node(svg, "text", { x: X(i), y: box.b + 19, "text-anchor": "middle" }, i));
    node(svg, "text", { x: box.r, y: box.h - 3, "text-anchor": "end" }, "k");
}
function bars(svg, rows, labels) {
    const box = frame(svg, 35),
        max = Math.ceil(Math.max(...rows.map((r) => r.N)) / 4) * 4;
    grid(svg, box, 0, max);
    const group = (box.r - box.l) / rows.length,
        width = Math.min(45, group * 0.55);
    rows.forEach((r, i) => {
        const x = box.l + group * (i + 0.5),
            h = ((box.b - box.t) * r.N) / max;
        const bar = node(svg, "rect", {
            x: x - width / 2,
            y: box.b - h,
            width,
            height: h,
            rx: 2,
            class: i === 0 ? "baseline" : "bar",
        });
        node(bar, "title", {}, `${labels[i]}: ${r.N} обчислень`);
        node(svg, "text", { x, y: box.b - h - 6, "text-anchor": "middle", class: "value" }, r.N);
        node(svg, "text", { x, y: box.b + 17, "text-anchor": "middle" }, labels[i]);
    });
}
function drawResearch() {
    if (!data) return;
    const groups = [
        ["Крок", "Початковий крок h", "1"],
        ["Коефіцієнт", "Коефіцієнт α", "2"],
        ["Точка", "Початкова точка", "(0;0)"],
    ];
    $("charts").replaceChildren();
    for (const [group, title, baseline] of groups) {
        const figure = document.createElement("figure"),
            cap = document.createElement("figcaption");
        cap.textContent = title + ": N";
        figure.append(cap);
        $("charts").append(figure);
        const svg = node(figure, "svg", { class: "chart", role: "img", "aria-label": title + ", кількість обчислень" });
        const rows = [data[0], ...data.filter((r) => r.group === group)];
        bars(svg, rows, [baseline, ...rows.slice(1).map((r) => r.label.replace(/ /g, ""))]);
    }
}
function error(message = "") {
    $("error").textContent = message;
    $("error").hidden = !message;
}
function run(event) {
    event?.preventDefault();
    error();
    last = null;
    $("output").hidden = true;
    try {
        if (!$("form").reportValidity()) return;
        const start = vector($("start").value),
            steps = vector($("steps").value);
        const h = steps.length === 1 ? start.map(() => steps[0]) : steps;
        const f = DO.compile($("expr").value, start.length);
        const r = DO.minimize(f, start, h, $("alpha").valueAsNumber, $("eps").valueAsNumber);
        last = { ...r, initial: f(start) };
        $("metrics").replaceChildren();
        for (const [name, v] of [
            ["Точка мінімуму", vec(r.x)],
            ["f(x*)", fmt(r.y)],
            ["Ітерації", r.k],
            ["Обчислення N", r.N],
            ["Кінцевий крок", vec(r.h)],
        ]) {
            const div = document.createElement("div"),
                dt = document.createElement("dt"),
                dd = document.createElement("dd");
            dt.textContent = name;
            dd.textContent = v;
            div.append(dt, dd);
            $("metrics").append(div);
        }
        table(
            $("trace"),
            ["k", "Етап", "Пробна точка", "f пробна", "Базова точка", "f базова", "Крок після", "N"],
            r.rows.map((t) => [t.k, t.stage, vec(t.trial), t.trialY, vec(t.x), t.y, vec(t.h), t.N]),
        );
        $("output").hidden = false;
        drawConvergence();
    } catch (e) {
        error(e.message);
    }
}
$("form").addEventListener("submit", run);
$("all").addEventListener("click", () => {
    data = DO.experiments();
    table(
        $("experiments"),
        ["Серія", "Старт", "h₀", "α", "x*", "f(x*)", "k", "N", "Похибка"],
        data.map((r) => [r.group, vec(r.start), vec(r.steps), r.alpha, vec(r.x), r.y, r.k, r.N, r.error]),
    );
    $("research").hidden = false;
    drawResearch();
    $("research").scrollIntoView({ block: "start" });
});
window.addEventListener("resize", () => {
    drawConvergence();
    drawResearch();
});
run();
