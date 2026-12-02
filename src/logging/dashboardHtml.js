export const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AyurGyani — Evals & Live Logs</title>
  <style>
    :root { color-scheme: dark; --bg: #0b1117; --card: #121b24; --border: #243242; --text: #e6edf3; --muted: #8b9bb0; --green: #2ea043; --red: #f85149; --amber: #d29922; --accent: #3fb950; }
    * { box-sizing: border-box; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
    body { margin: 0; padding: 24px; background: var(--bg); color: var(--text); }
    header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 20px; }
    h1 { margin: 0; font-size: 20px; }
    .actions { display: flex; gap: 10px; align-items: center; }
    button { background: var(--green); color: #fff; border: none; padding: 8px 14px; border-radius: 6px; cursor: pointer; font-weight: 600; }
    button.secondary { background: #1f2d3d; border: 1px solid var(--border); }
    button:disabled { opacity: 0.5; cursor: not-allowed; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 20px; }
    .card { background: var(--card); border: 1px solid var(--border); border-radius: 8px; padding: 14px; }
    .label { font-size: 12px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .value { font-size: 24px; font-weight: 700; margin-top: 4px; }
    .section { background: var(--card); border: 1px solid var(--border); border-radius: 8px; padding: 16px; margin-bottom: 20px; }
    h2 { margin: 0 0 12px; font-size: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--border); }
    th { color: var(--muted); font-weight: 600; }
    .badge { padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }
    .pass { background: rgba(46,160,67,0.2); color: #56d364; }
    .fail { background: rgba(248,81,73,0.2); color: #ff7b72; }
    .warn { background: rgba(210,153,34,0.2); color: #e3b341; }
    .log-feed { max-height: 360px; overflow-y: auto; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; background: #080d12; border: 1px solid var(--border); border-radius: 6px; padding: 10px; }
    .log-line { padding: 4px 0; border-bottom: 1px dashed #1a2430; word-break: break-word; }
    .status-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--accent); margin-right: 6px; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>🌿 AyurGyani — Evals &amp; Live Observability</h1>
      <div style="font-size:12px;color:var(--muted);margin-top:4px;"><span class="status-dot"></span>Live SSE stream connected</div>
    </div>
    <div class="actions">
      <button id="btnOffline" onclick="runEvals('offline')">Run Offline Evals</button>
      <button id="btnLive" class="secondary" onclick="runEvals('live')">Run Live Evals</button>
      <button class="secondary" onclick="loadData()">Refresh</button>
    </div>
  </header>

  <div class="grid" id="kpiGrid"></div>

  <div class="section">
    <h2>Latest Eval Results</h2>
    <table>
      <thead><tr><th>Status</th><th>Case ID</th><th>Type</th><th>Category</th><th>Score</th><th>Latency</th><th>Model</th></tr></thead>
      <tbody id="evalBody"><tr><td colspan="7" style="color:var(--muted)">Loading...</td></tr></tbody>
    </table>
  </div>

  <div class="section">
    <h2>Live Logs &amp; Traces</h2>
    <div class="log-feed" id="logFeed"></div>
  </div>

  <script>
    function addLogLine(obj) {
      const feed = document.getElementById("logFeed");
      const div = document.createElement("div");
      div.className = "log-line";
      div.textContent = JSON.stringify(obj);
      feed.prepend(div);
      while (feed.children.length > 100) feed.removeChild(feed.lastChild);
    }

    async function loadData() {
      const res = await fetch("/evals");
      const data = await res.json();
      const rep = data.latestEvalReport;
      const m = data.liveApiMetrics || {};

      const kpis = [
        { label: "Eval Pass Rate", value: rep ? rep.summary.passRatePercent + "% (" + rep.summary.passed + "/" + rep.summary.total + ")" : "N/A" },
        { label: "Eval Mode", value: rep ? rep.mode.toUpperCase() : "N/A" },
        { label: "API Avg Latency", value: (m.avgLatencyMs || 0) + " ms" },
        { label: "API P95 Latency", value: (m.p95LatencyMs || 0) + " ms" },
        { label: "Traces Sampled", value: m.sampleSize || 0 },
        { label: "Total Tokens", value: m.tokenTotals ? m.tokenTotals.totalTokens : 0 }
      ];

      document.getElementById("kpiGrid").innerHTML = kpis.map(k =>
        '<div class="card"><div class="label">' + k.label + '</div><div class="value">' + k.value + '</div></div>'
      ).join("");

      const tbody = document.getElementById("evalBody");
      if (!rep || !rep.results || rep.results.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="color:var(--muted)">No eval report yet. Click "Run Offline Evals".</td></tr>';
      } else {
        tbody.innerHTML = rep.results.map(r =>
          '<tr>' +
            '<td><span class="badge ' + (r.passed ? 'pass' : 'fail') + '">' + (r.passed ? 'PASS' : 'FAIL') + '</span></td>' +
            '<td>' + r.id + '</td>' +
            '<td>' + r.type + '</td>' +
            '<td>' + r.category + '</td>' +
            '<td>' + r.score + '</td>' +
            '<td>' + r.latencyMs + ' ms</td>' +
            '<td>' + (r.modelUsed || '-') + '</td>' +
          '</tr>'
        ).join("");
      }

      const feed = document.getElementById("logFeed");
      feed.innerHTML = "";
      (data.recentLogs || []).slice().reverse().forEach(addLogLine);
    }

    async function runEvals(mode) {
      const b1 = document.getElementById("btnOffline");
      const b2 = document.getElementById("btnLive");
      b1.disabled = true; b2.disabled = true;
      try {
        await fetch("/evals/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode })
        });
        await loadData();
      } finally {
        b1.disabled = false; b2.disabled = false;
      }
    }

    const sse = new EventSource("/logs/stream");
    sse.addEventListener("trace", e => { addLogLine(JSON.parse(e.data)); loadData(); });
    sse.addEventListener("log", e => addLogLine(JSON.parse(e.data)));

    loadData();
  </script>
</body>
</html>`;
