const fs = require("node:fs");
const assert = require("node:assert/strict");
const { compile, minimize, experiments } = require("./algorithms");
const data = experiments();
for (const r of data) {
    assert(Math.max(...r.h) <= r.eps);
    assert(r.error <= Math.hypot(r.eps, r.eps));
    assert.equal(r.k, r.rows.length);
    let lastY = compile(r.expr, 2)(r.start),
        lastN = 1;
    for (const t of r.rows) {
        assert(t.y <= lastY && t.N > lastN);
        assert.equal(t.y, compile(r.expr, 2)(t.x));
        lastY = t.y;
        lastN = t.N;
    }
    assert.equal(r.N, lastN);
    let calls = 0;
    const f = compile(r.expr, 2);
    const check = minimize(
        (x) => {
            calls++;
            return f(x);
        },
        r.start,
        r.steps,
        r.alpha,
        r.eps,
    );
    assert.equal(check.N, calls);
}
assert.equal(compile("x1^2+x2^2+x3^2", 3)([1, 2, 3]), 14);
assert.throws(() => compile("x4", 3));
assert.throws(() => minimize((x) => x[0] ** 2, [0, 0], [1, 1], 1, 0.01));
const fmt = (x) => (Array.isArray(x) ? x.join(" ") : x);
const cols = ["group", "label", "start", "steps", "alpha", "eps", "x", "y", "k", "N", "h", "error"];
const csv = (keys, rows) =>
    "\ufeff" +
    keys.join(";") +
    "\n" +
    rows.map((r) => keys.map((k) => '"' + String(fmt(r[k])).replace(/"/g, '""') + '"').join(";")).join("\n") +
    "\n";
fs.writeFileSync(__dirname + "/results.json", JSON.stringify(data, null, 2));
fs.writeFileSync(__dirname + "/results.csv", csv(cols, data));
fs.writeFileSync(
    __dirname + "/iterations.csv",
    csv(
        ["label", "k", "stage", "trial", "trialY", "accepted", "x", "y", "before", "h", "N"],
        data.flatMap((r) => r.rows.map((t) => ({ label: r.label, ...t }))),
    ),
);
console.table(data.map(({ group, label, x, y, k, N, error }) => ({ group, label, x: x.join("; "), y, k, N, error })));
