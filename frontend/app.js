const eventLabels = {
  temperature: "温度超标",
  delay: "配送延误",
  package_damage: "包装破损",
  shortage: "缺货少件",
};

const statusLabels = {
  pending: "待处理",
  approved: "已通过",
  rejected: "已驳回",
  more_info: "补充资料",
  withdrawn: "已撤回",
};

const state = {
  claims: [],
  currentClaim: null,
  currentView: "list",
};

const claimForm = document.querySelector("#claimForm");
const formMessage = document.querySelector("#formMessage");
const claimList = document.querySelector("#claimList");
const statusFilter = document.querySelector("#statusFilter");
const eventFilter = document.querySelector("#eventFilter");
const template = document.querySelector("#claimTemplate");
const listPanel = document.querySelector("#listPanel");
const detailPanel = document.querySelector("#detailPanel");
const detailTitle = document.querySelector("#detailTitle");
const detailSubtitle = document.querySelector("#detailSubtitle");
const detailStatusPill = document.querySelector("#detailStatusPill");
const detailContent = document.querySelector("#detailContent");
const backToList = document.querySelector("#backToList");

claimForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(claimForm);
  const payload = {
    shipmentNo: form.get("shipmentNo"),
    storeName: form.get("storeName"),
    contactName: form.get("contactName"),
    eventType: form.get("eventType"),
    temperatureCelsius: Number(form.get("temperatureCelsius")),
    requestedAmount: Number(form.get("requestedAmount")),
    description: form.get("description"),
  };

  setMessage("正在提交...", "");
  try {
    const response = await fetch("/api/claims", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "提交失败");
    }
    claimForm.reset();
    claimForm.elements.temperatureCelsius.value = "8.5";
    setMessage("赔付申请已创建。", "success");
    await loadClaims();
  } catch (error) {
    setMessage(error.message, "error");
  }
});

statusFilter.addEventListener("change", loadClaims);
eventFilter.addEventListener("change", loadClaims);

backToList.addEventListener("click", () => {
  navigateToList();
});

window.addEventListener("hashchange", handleRoute);

function handleRoute() {
  const hash = window.location.hash;
  const match = hash.match(/^#\/claim\/(.+)$/);
  if (match) {
    const id = decodeURIComponent(match[1]);
    showDetailView(id);
  } else {
    showListView();
  }
}

function navigateToList() {
  if (window.location.hash) {
    history.pushState(null, "", window.location.pathname + window.location.search);
    handleRoute();
  }
}

function navigateToDetail(id) {
  const hash = `#/claim/${encodeURIComponent(id)}`;
  if (window.location.hash !== hash) {
    history.pushState(null, "", hash);
    handleRoute();
  }
}

function showListView() {
  state.currentView = "list";
  state.currentClaim = null;
  listPanel.hidden = false;
  detailPanel.hidden = true;
  loadClaims();
}

async function showDetailView(id) {
  state.currentView = "detail";
  listPanel.hidden = true;
  detailPanel.hidden = false;
  renderDetailLoading();
  try {
    const claim = await fetchClaim(id);
    state.currentClaim = claim;
    renderDetail(claim);
  } catch (error) {
    state.currentClaim = null;
    renderDetailError(error.message);
  }
}

async function fetchClaim(id) {
  const response = await fetch(`/api/claims/${encodeURIComponent(id)}`);
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 410) {
      throw new Error("该申请已撤回，无法查看详情");
    }
    throw new Error(result.error || "加载失败");
  }
  return result;
}

function renderDetailLoading() {
  detailTitle.textContent = "申请详情";
  detailSubtitle.textContent = "";
  detailStatusPill.textContent = "";
  detailStatusPill.className = "status-pill";
  detailContent.innerHTML = `<div class="detail-loading">加载中...</div>`;
}

function renderDetailError(message) {
  const isWithdrawn = message.includes("已撤回");
  detailTitle.textContent = isWithdrawn ? "申请已撤回" : "申请不存在";
  detailSubtitle.textContent = "";
  detailStatusPill.textContent = "";
  detailStatusPill.className = "status-pill";
  detailContent.innerHTML = `
    <div class="detail-error">
      <h3>${isWithdrawn ? "该申请已撤回" : "无法查看申请"}</h3>
      <p>${escapeHTML(message)}</p>
      <button class="primary-action" id="errorBackBtn" style="margin-top:16px;min-width:120px;">返回列表</button>
    </div>
  `;
  const backBtn = detailContent.querySelector("#errorBackBtn");
  if (backBtn) {
    backBtn.addEventListener("click", navigateToList);
  }
}

function renderDetail(claim) {
  detailTitle.textContent = `${claim.shipmentNo} · ${claim.storeName}`;
  detailSubtitle.textContent = `${eventLabels[claim.eventType]} · ${claim.contactName} · ${formatTime(claim.createdAt)}`;

  detailStatusPill.textContent = statusLabels[claim.status];
  detailStatusPill.className = `status-pill status-${claim.status}`;

  detailContent.innerHTML = "";

  const amountBlock = document.createElement("div");
  amountBlock.className = "detail-amount";
  amountBlock.innerHTML = `
    <strong>${formatMoney(claim.requestedAmount)}</strong>
    <small>申诉金额</small>
  `;
  detailContent.append(amountBlock);

  const descSection = document.createElement("div");
  descSection.className = "detail-section";
  descSection.innerHTML = `
    <h3>异常说明</h3>
    <p class="detail-desc">${escapeHTML(claim.description)}</p>
  `;
  detailContent.append(descSection);

  const infoSection = document.createElement("div");
  infoSection.className = "detail-section";
  infoSection.innerHTML = `
    <h3>详细信息</h3>
    <div class="detail-grid">
      <div class="detail-item">
        <strong>到货温度</strong>
        <span>${claim.temperatureCelsius.toFixed(1)} C</span>
      </div>
      <div class="detail-item">
        <strong>处理状态</strong>
        <span>${statusLabels[claim.status]}</span>
      </div>
      <div class="detail-item">
        <strong>赔付金额</strong>
        <span>${formatMoney(claim.approvedAmount)}</span>
      </div>
      <div class="detail-item">
        <strong>处理说明</strong>
        <span>${escapeHTML(claim.handlerNote || "未处理")}</span>
      </div>
    </div>
  `;
  detailContent.append(infoSection);

  if (claim.status === "pending") {
    const resolveSection = document.createElement("div");
    resolveSection.className = "detail-section";
    resolveSection.innerHTML = `
      <h3>处理申请</h3>
      <form class="resolve-form" id="detailResolveForm">
        <select name="status" aria-label="处理结果">
          <option value="approved">通过赔付</option>
          <option value="rejected">驳回申请</option>
          <option value="more_info">补充资料</option>
        </select>
        <input name="approvedAmount" type="number" min="0" max="100000" step="0.01" placeholder="赔付金额">
        <input name="handlerNote" maxlength="300" placeholder="处理说明" required>
        <button type="submit">保存处理</button>
      </form>
    `;
    detailContent.append(resolveSection);

    const form = resolveSection.querySelector("#detailResolveForm");
    form.addEventListener("submit", (event) => resolveClaimDetail(event, claim.id));
    form.elements.status.addEventListener("change", () => syncApprovedAmount(form));
    syncApprovedAmount(form);
  }
}

async function resolveClaimDetail(event, id) {
  event.preventDefault();
  const form = event.currentTarget;
  const status = form.elements.status.value;
  const payload = {
    status,
    approvedAmount: status === "approved" ? Number(form.elements.approvedAmount.value) : 0,
    handlerNote: form.elements.handlerNote.value,
  };

  const submitBtn = form.querySelector("button[type='submit']");
  const originalText = submitBtn.textContent;
  submitBtn.disabled = true;
  submitBtn.textContent = "保存中...";

  try {
    const response = await fetch(`/api/claims/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "处理失败");
    }
    state.currentClaim = result;
    renderDetail(result);
    loadClaims();
  } catch (error) {
    submitBtn.disabled = false;
    submitBtn.textContent = originalText;
    alert(error.message);
  }
}

async function loadClaims() {
  const query = new URLSearchParams();
  if (statusFilter.value) query.set("status", statusFilter.value);
  if (eventFilter.value) query.set("eventType", eventFilter.value);

  try {
    const response = await fetch(`/api/claims?${query.toString()}`);
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "读取失败");
    }
    state.claims = result;
    renderClaims();
    renderSummary();
  } catch (error) {
    claimList.innerHTML = `<div class="empty">${escapeHTML(error.message)}</div>`;
  }
}

function renderClaims() {
  claimList.replaceChildren();
  if (state.claims.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "暂无符合条件的赔付申请";
    claimList.append(empty);
    return;
  }

  state.claims.forEach((claim) => {
    const node = template.content.firstElementChild.cloneNode(true);
    node.classList.add("clickable");
    node.querySelector("h3").textContent = `${claim.shipmentNo} · ${claim.storeName}`;
    node.querySelector(".meta").textContent = `${eventLabels[claim.eventType]} · ${claim.contactName} · ${formatTime(claim.createdAt)}`;
    node.querySelector(".amount-block strong").textContent = formatMoney(claim.requestedAmount);
    node.querySelector(".description").textContent = claim.description;

    const status = node.querySelector(".status-pill");
    status.textContent = statusLabels[claim.status];
    status.classList.add(`status-${claim.status}`);

    const details = node.querySelector(".details");
    details.append(
      detailItem("到货温度", `${claim.temperatureCelsius.toFixed(1)} C`),
      detailItem("处理状态", statusLabels[claim.status]),
      detailItem("赔付金额", formatMoney(claim.approvedAmount)),
      detailItem("处理说明", claim.handlerNote || "未处理")
    );

    const resolveForm = node.querySelector(".resolve-form");
    if (claim.status !== "pending") {
      resolveForm.hidden = true;
    } else {
      resolveForm.addEventListener("submit", (event) => {
        event.stopPropagation();
        resolveClaim(event, claim.id);
      });
      resolveForm.elements.status.addEventListener("change", () => syncApprovedAmount(resolveForm));
      syncApprovedAmount(resolveForm);

      const withdrawBtn = document.createElement("button");
      withdrawBtn.type = "button";
      withdrawBtn.className = "withdraw-btn";
      withdrawBtn.textContent = "撤回申请";
      withdrawBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        if (confirm("确认撤回该赔付申请？撤回后无法恢复。")) {
          withdrawClaim(claim.id);
        }
      });
      resolveForm.after(withdrawBtn);
    }

    node.addEventListener("click", (event) => {
      if (event.target.closest(".resolve-form") || event.target.closest(".withdraw-btn")) return;
      if (claim.status === "withdrawn") {
        navigateToDetail(claim.id);
        return;
      }
      navigateToDetail(claim.id);
    });

    claimList.append(node);
  });
}

async function resolveClaim(event, id) {
  event.preventDefault();
  const form = event.currentTarget;
  const status = form.elements.status.value;
  const payload = {
    status,
    approvedAmount: status === "approved" ? Number(form.elements.approvedAmount.value) : 0,
    handlerNote: form.elements.handlerNote.value,
  };

  try {
    const response = await fetch(`/api/claims/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "处理失败");
    }
    setMessage("处理结果已保存。", "success");
    await loadClaims();
  } catch (error) {
    setMessage(error.message, "error");
  }
}

async function withdrawClaim(id) {
  try {
    const response = await fetch(`/api/claims/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "撤回失败");
    }
    setMessage("申请已撤回。", "success");
    if (state.currentView === "detail" && state.currentClaim && state.currentClaim.id === id) {
      renderDetailError("该申请已撤回，无法查看详情");
    }
    await loadClaims();
  } catch (error) {
    setMessage(error.message, "error");
  }
}

function syncApprovedAmount(form) {
  const approved = form.elements.status.value === "approved";
  form.elements.approvedAmount.disabled = !approved;
  form.elements.approvedAmount.required = approved;
  if (!approved) {
    form.elements.approvedAmount.value = "";
  }
}

function renderSummary() {
  const allClaims = state.claims;
  const pending = allClaims.filter((claim) => claim.status === "pending").length;
  const approvedAmount = allClaims.reduce((sum, claim) => sum + claim.approvedAmount, 0);
  document.querySelector("#totalCount").textContent = String(allClaims.length);
  document.querySelector("#pendingCount").textContent = String(pending);
  document.querySelector("#approvedAmount").textContent = formatMoney(approvedAmount);
}

function detailItem(label, value) {
  const item = document.createElement("span");
  const title = document.createElement("strong");
  title.textContent = label;
  item.append(title, document.createTextNode(value));
  return item;
}

function formatMoney(value) {
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    maximumFractionDigits: 2,
  }).format(value || 0);
}

function formatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function setMessage(text, type) {
  formMessage.textContent = text;
  formMessage.className = `message ${type || ""}`.trim();
}

function escapeHTML(value) {
  return value.replace(/[&<>"']/g, (char) => {
    const replacements = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };
    return replacements[char];
  });
}

handleRoute();
