/* Agent-driven homepage widgets: Daily Agent Pulse + Agent Factory Org Chart.
 * Fetches data/daily_pulse.json and data/org_chart.json at page load with zero external dependencies.
 */
(function () {
  "use strict";

  const ROLE_LABELS = {
    manager: "Manager",
    builder: "Builder",
    coordinator: "Coordinator",
    specialist: "Specialist",
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function formatTimestamp(isoString) {
    if (!isoString) return "";
    const parsed = new Date(isoString);
    if (Number.isNaN(parsed.getTime())) return isoString;
    return parsed.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  /* ------------------------------ Daily Pulse ------------------------------ */
  function renderDailyPulse(container, data) {
    container.innerHTML = "";

    const topRow = el("div", "pulse-meta");
    const eyebrow = el("span", "pulse-eyebrow");
    eyebrow.appendChild(el("span", "status-dot status-active"));
    eyebrow.appendChild(document.createTextNode("Daily Agent Pulse"));
    topRow.appendChild(eyebrow);

    const rightMeta = el("div", "pulse-meta-right");
    if (data.date) {
      rightMeta.appendChild(el("span", "pulse-date", data.date));
    }
    if (data.source_agent) {
      rightMeta.appendChild(el("span", "agent-pill", data.source_agent));
    }
    topRow.appendChild(rightMeta);

    const headline = el("h3", "pulse-headline", data.headline || "Agent Pulse Update");
    const summary = el("p", "pulse-summary", data.summary || "");

    container.appendChild(topRow);
    container.appendChild(headline);
    container.appendChild(summary);
  }

  async function loadDailyPulse() {
    const container = document.getElementById("daily-agent-pulse");
    if (!container) return;

    try {
      const resp = await fetch("data/daily_pulse.json", { cache: "no-store" });
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const data = await resp.json();
      renderDailyPulse(container, data);
    } catch (err) {
      container.innerHTML = "";
      container.appendChild(
        el("p", "agent-widget-error", "Daily Agent Pulse is currently unavailable.")
      );
    }
  }

  /* ------------------------------- Org Chart ------------------------------- */
  function createOrgNodeCard(node, stepNumber) {
    const roleKey = (node.role || "specialist").toLowerCase();
    const statusKey = (node.status || "active").toLowerCase();

    const card = el("article", "org-node org-role-" + roleKey);
    card.dataset.nodeId = node.id;
    card.setAttribute("tabindex", "0");

    const header = el("div", "org-node-header");
    const leftBadges = el("div", "org-node-header-left");
    if (typeof stepNumber === "number") {
      leftBadges.appendChild(el("span", "step-badge", "Step " + stepNumber));
    }
    leftBadges.appendChild(el("span", "role-badge", ROLE_LABELS[roleKey] || roleKey));
    header.appendChild(leftBadges);

    const statusWrap = el("span", "status-wrap");
    statusWrap.appendChild(el("span", "status-dot status-" + statusKey));
    statusWrap.appendChild(el("span", "status-text", statusKey));
    header.appendChild(statusWrap);
    card.appendChild(header);

    card.appendChild(el("h3", "org-node-title", node.label || node.id));

    const metaRow = el("div", "org-node-meta");
    if (node.model) {
      metaRow.appendChild(el("span", "model-pill", node.model));
    }
    if (node.pattern) {
      metaRow.appendChild(el("span", "pattern-pill", node.pattern));
    }
    if (metaRow.childNodes.length > 0) {
      card.appendChild(metaRow);
    }

    if (node.description) {
      card.appendChild(el("p", "org-node-desc", node.description));
    }

    if (Array.isArray(node.tools) && node.tools.length > 0) {
      const toolsWrap = el("div", "org-node-tools");
      node.tools.forEach(function (toolName) {
        toolsWrap.appendChild(el("span", "tool-pill", toolName));
      });
      card.appendChild(toolsWrap);
    }

    return card;
  }

  function createFlowConnector(label) {
    const wrap = el("div", "org-flow-connector");
    wrap.appendChild(el("span", "org-flow-line"));
    if (label) {
      wrap.appendChild(el("span", "org-flow-label", label));
    }
    wrap.appendChild(el("span", "org-flow-arrow", "▾"));
    return wrap;
  }

  function drawTopTreeEdges(stage, svg, edges, activeNodeId) {
    const svgNS = "http://www.w3.org/2000/svg";
    const stageRect = stage.getBoundingClientRect();
    if (stageRect.width === 0 || stageRect.height === 0) return;

    svg.setAttribute("width", String(stageRect.width));
    svg.setAttribute("height", String(stageRect.height));
    svg.setAttribute("viewBox", "0 0 " + stageRect.width + " " + stageRect.height);
    svg.innerHTML = "";

    const defs = document.createElementNS(svgNS, "defs");
    function makeMarker(id, color) {
      const marker = document.createElementNS(svgNS, "marker");
      marker.setAttribute("id", id);
      marker.setAttribute("viewBox", "0 0 10 10");
      marker.setAttribute("refX", "8");
      marker.setAttribute("refY", "5");
      marker.setAttribute("markerWidth", "6");
      marker.setAttribute("markerHeight", "6");
      marker.setAttribute("orient", "auto-start-reverse");

      const arrow = document.createElementNS(svgNS, "path");
      arrow.setAttribute("d", "M 0 1 L 10 5 L 0 9 z");
      arrow.setAttribute("fill", color);
      marker.appendChild(arrow);
      return marker;
    }

    defs.appendChild(makeMarker("org-arrow", "#9e9e9e"));
    defs.appendChild(makeMarker("org-arrow-active", "#1a1a1a"));
    svg.appendChild(defs);

    const cardMap = new Map();
    stage.querySelectorAll(".org-node").forEach(function (card) {
      cardMap.set(card.dataset.nodeId, card);
    });

    edges.forEach(function (edge) {
      const fromEl = cardMap.get(edge.from);
      const toEl = cardMap.get(edge.to);
      if (!fromEl || !toEl) return;

      const fromRect = fromEl.getBoundingClientRect();
      const toRect = toEl.getBoundingClientRect();

      const x1 = fromRect.left + fromRect.width / 2 - stageRect.left;
      const y1 = fromRect.bottom - stageRect.top;
      const x2 = toRect.left + toRect.width / 2 - stageRect.left;
      const y2 = toRect.top - stageRect.top - 2;
      const midY = y1 + (y2 - y1) * 0.52;

      const pathD =
        "M " + x1 + " " + y1 +
        " C " + x1 + " " + midY + ", " + x2 + " " + midY + ", " + x2 + " " + y2;

      const isHighlighted =
        activeNodeId && (edge.from === activeNodeId || edge.to === activeNodeId);

      const path = document.createElementNS(svgNS, "path");
      path.setAttribute("d", pathD);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", isHighlighted ? "#1a1a1a" : "#b5b5b5");
      path.setAttribute("stroke-width", isHighlighted ? "2.2" : "1.6");
      path.setAttribute(
        "marker-end",
        isHighlighted ? "url(#org-arrow-active)" : "url(#org-arrow)"
      );
      svg.appendChild(path);

      if (edge.label) {
        const text = document.createElementNS(svgNS, "text");
        text.setAttribute("x", String((x1 + x2) / 2));
        text.setAttribute("y", String(midY - 5));
        text.setAttribute("text-anchor", "middle");
        text.setAttribute("class", isHighlighted ? "org-edge-label active" : "org-edge-label");
        text.textContent = edge.label;
        svg.appendChild(text);
      }
    });
  }

  function renderOrgChart(container, data) {
    container.innerHTML = "";

    const nodes = Array.isArray(data.nodes) ? data.nodes : [];
    const edges = Array.isArray(data.edges) ? data.edges : [];
    if (nodes.length === 0) {
      container.appendChild(el("p", "agent-widget-error", "No agent nodes found."));
      return;
    }

    const managers = nodes.filter(function (n) {
      return (n.role || "").toLowerCase() === "manager";
    });
    const builders = nodes.filter(function (n) {
      return (n.role || "").toLowerCase() === "builder";
    });
    const coordinators = nodes.filter(function (n) {
      return (n.role || "").toLowerCase() === "coordinator";
    });
    const specialists = nodes.filter(function (n) {
      return (n.role || "").toLowerCase() === "specialist";
    });

    // Group specialists under their parent coordinator (falling back to edge lookup if parent omitted)
    const specialistsByCoord = new Map();
    coordinators.forEach(function (c) {
      specialistsByCoord.set(c.id, []);
    });

    const orphanSpecialists = [];
    specialists.forEach(function (spec) {
      let parentId = spec.parent;
      if (!parentId) {
        const match = edges.find(function (e) {
          return e.to === spec.id && specialistsByCoord.has(e.from);
        });
        if (match) parentId = match.from;
      }
      if (parentId && specialistsByCoord.has(parentId)) {
        specialistsByCoord.get(parentId).push(spec);
      } else {
        orphanSpecialists.push(spec);
      }
    });

    const stage = el("div", "org-chart-stage");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "org-edges-svg");
    svg.setAttribute("aria-hidden", "true");
    stage.appendChild(svg);

    const layoutWrap = el("div", "org-layout");

    // Tier 1: Manager
    if (managers.length > 0) {
      const mgrTier = el("div", "org-top-tier");
      managers.forEach(function (m) {
        mgrTier.appendChild(createOrgNodeCard(m));
      });
      layoutWrap.appendChild(mgrTier);
    }

    // Tier 2: Builder
    if (builders.length > 0) {
      const bldTier = el("div", "org-top-tier");
      builders.forEach(function (b) {
        bldTier.appendChild(createOrgNodeCard(b));
      });
      layoutWrap.appendChild(bldTier);
    }

    // Tier 3+: Dedicated Team Pods (each Coordinator + its Specialists cleanly grouped)
    if (coordinators.length > 0) {
      const teamsGrid = el("div", "org-teams-grid");

      coordinators.forEach(function (coord) {
        const pod = el("div", "org-team-pod");
        pod.appendChild(createOrgNodeCard(coord));

        const members = specialistsByCoord.get(coord.id) || [];
        if (members.length > 0) {
          const isSequential = (coord.pattern || "").toLowerCase() === "sequential";
          if (isSequential) {
            const seqWrap = el("div", "org-team-specialists pattern-sequential");
            members.forEach(function (member, idx) {
              seqWrap.appendChild(
                createFlowConnector(idx === 0 ? "pipeline start" : "next stage")
              );
              seqWrap.appendChild(createOrgNodeCard(member, idx + 1));
            });
            pod.appendChild(seqWrap);
          } else {
            pod.appendChild(createFlowConnector("AgentTool delegation"));
            const railWrap = el("div", "org-team-specialists pattern-agent-tool");
            members.forEach(function (member) {
              const branchItem = el("div", "org-branch-item");
              branchItem.appendChild(createOrgNodeCard(member));
              railWrap.appendChild(branchItem);
            });
            pod.appendChild(railWrap);
          }
        }

        teamsGrid.appendChild(pod);
      });

      layoutWrap.appendChild(teamsGrid);
    }

    if (orphanSpecialists.length > 0) {
      const orphanTier = el("div", "org-top-tier");
      orphanSpecialists.forEach(function (s) {
        orphanTier.appendChild(createOrgNodeCard(s));
      });
      layoutWrap.appendChild(orphanTier);
    }

    stage.appendChild(layoutWrap);
    container.appendChild(stage);

    // Only draw SVG tree connectors for top-level edges (Manager -> Builder -> Coordinators);
    // intra-team connectors are rendered cleanly inside each Team Pod without ever crossing cards.
    const topNodeIds = new Set(
      managers.concat(builders, coordinators).map(function (n) {
        return n.id;
      })
    );
    const topEdges = edges.filter(function (e) {
      return topNodeIds.has(e.from) && topNodeIds.has(e.to);
    });

    // Footer metadata line
    const summary = data.summary || {};
    const parts = [];
    if (data.source) parts.push("Source: " + data.source);
    if (typeof summary.coordinators === "number") {
      parts.push(
        summary.coordinators +
          (summary.coordinators === 1 ? " coordinator" : " coordinators")
      );
    }
    if (typeof summary.specialists === "number") {
      parts.push(
        summary.specialists +
          (summary.specialists === 1 ? " specialist" : " specialists")
      );
    }
    if (data.generated_at) {
      parts.push("Updated " + formatTimestamp(data.generated_at));
    }
    if (parts.length > 0) {
      container.appendChild(el("p", "org-chart-footer", parts.join(" · ")));
    }

    let activeNodeId = null;
    const scheduleDraw = function () {
      window.requestAnimationFrame(function () {
        drawTopTreeEdges(stage, svg, topEdges, activeNodeId);
      });
    };

    stage.querySelectorAll(".org-node").forEach(function (card) {
      const setActive = function (id) {
        activeNodeId = id;
        stage.querySelectorAll(".org-node").forEach(function (c) {
          c.classList.toggle("is-active", id !== null && c.dataset.nodeId === id);
        });
        scheduleDraw();
      };

      card.addEventListener("mouseenter", function () {
        setActive(card.dataset.nodeId);
      });
      card.addEventListener("mouseleave", function () {
        setActive(null);
      });
      card.addEventListener("focus", function () {
        setActive(card.dataset.nodeId);
      });
      card.addEventListener("blur", function () {
        setActive(null);
      });
    });

    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(scheduleDraw);
      ro.observe(stage);
    }
    window.addEventListener("resize", scheduleDraw);
    scheduleDraw();
  }

  async function loadOrgChart() {
    const container = document.getElementById("agent-org-chart");
    if (!container) return;

    try {
      const resp = await fetch("data/org_chart.json", { cache: "no-store" });
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const data = await resp.json();
      renderOrgChart(container, data);
    } catch (err) {
      container.innerHTML = "";
      container.appendChild(
        el("p", "agent-widget-error", "Agent Factory org chart is currently unavailable.")
      );
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    loadDailyPulse();
    loadOrgChart();
  });
})();
