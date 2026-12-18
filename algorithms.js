(function (root) {
    "use strict";
    function compile(source, dimension) {
        const s = source.toLowerCase().replace(/\s/g, "").replace(/,/g, ".");
        if (!s || s.length > 500) throw Error("Введіть коректну функцію (до 500 символів).");
        const tokens = s.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|[a-z]+[0-9]*|[()+\-*/^]/g) || [];
        if (tokens.join("") !== s) throw Error("Неприпустимий символ у функції.");
        let i = 0;
        const funcs = {
            abs: Math.abs,
            sqrt: Math.sqrt,
            exp: Math.exp,
            ln: Math.log,
            log: Math.log,
            sin: Math.sin,
            cos: Math.cos,
            tan: Math.tan,
        };
        function atom() {
            const t = tokens[i++];
            if (t === "(") {
                const g = expr();
                if (tokens[i++] !== ")") throw Error("Очікується )");
                return g;
            }
            if (/^x[1-9][0-9]*$/.test(t || "")) {
                const j = Number(t.slice(1)) - 1;
                if (j >= dimension) throw Error("Немає координати " + t);
                return (x) => x[j];
            }
            if (t === "x" || t === "y") {
                const j = t === "x" ? 0 : 1;
                if (j >= dimension) throw Error("Немає координати " + t);
                return (x) => x[j];
            }
            if (t === "pi") return () => Math.PI;
            if (t === "e") return () => Math.E;
            if (t && /^(\d|\.)/.test(t)) {
                const n = Number(t);
                return () => n;
            }
            if (Object.hasOwn(funcs, t)) {
                if (tokens[i++] !== "(") throw Error("Потрібні дужки після функції");
                const g = expr();
                if (tokens[i++] !== ")") throw Error("Очікується )");
                return (x) => funcs[t](g(x));
            }
            throw Error("Невідомий елемент: " + (t || "кінець виразу"));
        }
        function power() {
            let l = atom();
            if (tokens[i] === "^") {
                i++;
                const r = unary(),
                    p = l;
                l = (x) => Math.pow(p(x), r(x));
            }
            return l;
        }
        function unary() {
            if (tokens[i] === "+") {
                i++;
                return unary();
            }
            if (tokens[i] === "-") {
                i++;
                const g = unary();
                return (x) => -g(x);
            }
            return power();
        }
        function term() {
            let l = unary();
            while (tokens[i] === "*" || tokens[i] === "/") {
                const op = tokens[i++],
                    p = l,
                    r = unary();
                l = (x) => (op === "*" ? p(x) * r(x) : p(x) / r(x));
            }
            return l;
        }
        function expr() {
            let l = term();
            while (tokens[i] === "+" || tokens[i] === "-") {
                const op = tokens[i++],
                    p = l,
                    r = term();
                l = (x) => (op === "+" ? p(x) + r(x) : p(x) - r(x));
            }
            return l;
        }
        const g = expr();
        if (i !== tokens.length) throw Error("Зайві елементи у виразі; використовуйте явне множення.");
        return (x) => {
            const v = g(x);
            if (!Number.isFinite(v)) throw Error("Функція не має скінченного значення при x=" + x);
            return v;
        };
    }

    function minimize(f, start, steps, alpha, eps) {
        if (
            !Array.isArray(start) ||
            start.length < 2 ||
            start.length > 20 ||
            !start.every(Number.isFinite) ||
            steps.length !== start.length ||
            !steps.every((h) => Number.isFinite(h) && h > 0) ||
            !Number.isFinite(alpha) ||
            alpha <= 1 ||
            !Number.isFinite(eps) ||
            eps <= 0
        )
            throw Error("Потрібні 2–20 координат, hᵢ > 0, α > 1 та ε > 0.");
        let N = 0,
            h = steps.slice(),
            base = start.slice(),
            rows = [];
        function value(x) {
            if (!x.every(Number.isFinite)) throw Error("Нескінченна координата.");
            if (++N > 200000) throw Error("Перевищено ліміт обчислень функції.");
            const y = f(x);
            if (!Number.isFinite(y)) throw Error("Нескінченне значення функції.");
            return y;
        }
        let y = value(base);
        function explore(point, val) {
            const x = point.slice();
            for (let i = 0; i < x.length; i++) {
                const old = x[i];
                x[i] = old + h[i];
                if (x[i] === old) throw Error("Крок менший за машинну точність.");
                let trial = value(x);
                if (trial < val) {
                    val = trial;
                    continue;
                }
                x[i] = old - h[i];
                if (x[i] === old) throw Error("Крок менший за машинну точність.");
                trial = value(x);
                if (trial < val) val = trial;
                else x[i] = old;
            }
            return { x, y: val };
        }
        let previous = null;
        function record(stage, trial, accepted, before) {
            rows.push({
                k: rows.length + 1,
                stage,
                trial: trial.x.slice(),
                trialY: trial.y,
                accepted,
                x: base.slice(),
                y,
                before: before.slice(),
                h: h.slice(),
                N,
            });
        }
        while (Math.max(...h) > eps) {
            if (rows.length >= 10000) throw Error("Перевищено ліміт ітерацій.");
            const before = h.slice();
            const pattern = previous !== null;
            const point = pattern ? base.map((v, i) => 2 * v - previous[i]) : base;
            const trial = explore(point, pattern ? value(point) : y);
            if (trial.y < y) {
                previous = base;
                base = trial.x;
                y = trial.y;
                record(pattern ? "За зразком" : "Дослідницький", trial, true, before);
            } else {
                previous = null;
                // A rejected pattern returns to the ordinary exploratory search.
                // Only an unsuccessful exploratory search reduces the steps.
                if (!pattern) h = h.map((v) => v / alpha);
                record(pattern ? "За зразком" : "Зменшення кроку", trial, false, before);
            }
        }
        return { x: base, y, h, k: rows.length, N, rows };
    }
    const example = { expr: "(x1-2)^2+(x2-3)^2", start: [0, 0], steps: [1, 1], alpha: 2, eps: 0.01 };
    function experiments() {
        const cases = [
            ["Базовий", "Базовий", {}],
            ["Крок", "0,25", { steps: [0.25, 0.25] }],
            ["Крок", "0,7", { steps: [0.7, 0.7] }],
            ["Крок", "2", { steps: [2, 2] }],
            ["Коефіцієнт", "1,5", { alpha: 1.5 }],
            ["Коефіцієнт", "3", { alpha: 3 }],
            ["Точка", "(-3; 1)", { start: [-3, 1] }],
            ["Точка", "(1,4; 2,6)", { start: [1.4, 2.6] }],
            ["Точка", "(5; -2)", { start: [5, -2] }],
        ];
        return cases.map(([group, label, changes]) => {
            const input = { ...example, ...changes };
            const r = minimize(compile(input.expr, 2), input.start, input.steps, input.alpha, input.eps);
            return { group, label, ...input, ...r, error: Math.hypot(r.x[0] - 2, r.x[1] - 3) };
        });
    }
    const api = { compile, minimize, experiments, example };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.DO = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
