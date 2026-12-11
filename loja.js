"use strict";

const catalog = JSON.parse(document.querySelector("#catalog-data").textContent);
const products = new Map(catalog.items.map(product => [product.id, product]));
const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dialog = document.querySelector("#product-dialog");
const modalContent = document.querySelector("#product-content");
const menu = document.querySelector(".menu");
const navigation = document.querySelector("#nav");
const filters = [...document.querySelectorAll("[data-filter]")];
const cards = [...document.querySelectorAll(".card")];
const compactScreen = window.matchMedia("(max-width: 640px), (max-width: 940px) and (max-height: 520px)");
const checkoutDetails = document.querySelector(".checkout-details");
let selectedSlide = 0;
let feedbackTimer;
checkoutDetails.open = !compactScreen.matches;
compactScreen.addEventListener("change", () => {
  checkoutDetails.open = !compactScreen.matches;
  const ingredients = modalContent.querySelector(".ingredient-details");
  if (ingredients) ingredients.open = !compactScreen.matches;
});
const whatsappBase = "https://wa.me/5582999802770?text=";
const orderLeadTime = 2;
const maceioDate = new Intl.DateTimeFormat("en", {
  timeZone: "America/Maceio", year: "numeric", month: "2-digit", day: "2-digit"
});
const orderDateFormat = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeZone: "UTC"
});
let activeProduct;
let returnFocus;

function toggleMenu(open) {
  navigation.classList.toggle("open", open);
  menu.setAttribute("aria-expanded", String(open));
  menu.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
  menu.querySelector("use").setAttribute("href", open ? "#i-x" : "#i-list");
}
menu.addEventListener("click", () => toggleMenu(menu.getAttribute("aria-expanded") !== "true"));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    toggleMenu(false);
    menu.focus();
  }
});
navigation.addEventListener("click", () => toggleMenu(false));
window.matchMedia("(max-width: 760px)").addEventListener("change", () => toggleMenu(false));

function updateNavigation() {
  const sections = ["inicio", "cardapio", "encomendas"];
  const current = sections.filter(id => document.getElementById(id).getBoundingClientRect().top <= 130).pop() || "inicio";
  for (const link of navigation.querySelectorAll("a")) {
    if (link.hash === "#" + current) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}
window.addEventListener("scroll", updateNavigation, { passive: true });
updateNavigation();

filters.forEach(button => {
  button.addEventListener("click", () => {
    filters.forEach(filter => filter.setAttribute("aria-pressed", String(filter === button)));
    let count = 0;
    for (const card of cards) {
      card.hidden = button.dataset.filter !== "all" && card.dataset.group !== button.dataset.filter;
      if (!card.hidden) count += 1;
    }
    document.querySelector("#filter-status").textContent = count + " produtos exibidos.";
  });
});

let coverTimer;
function rotateCover() {
  selectedSlide = (selectedSlide + 1) % catalog.slides.length;
  const [image, title] = catalog.slides[selectedSlide];
  document.querySelector("#hero-mobile").srcset = "assets/" + image + "-720.webp";
  const photo = document.querySelector("#hero-image");
  photo.src = "assets/" + image + ".webp";
  photo.alt = title + ", da Portaria dos Queijos";
}
function scheduleCover() {
  clearInterval(coverTimer);
  if (!document.hidden && catalog.slides.length > 1) coverTimer = setInterval(rotateCover, 10000);
}
document.addEventListener("visibilitychange", scheduleCover);
scheduleCover();

function earliestOrderDate(now = new Date()) {
  const date = Object.fromEntries(maceioDate.formatToParts(now).map(({ type, value }) => [type, value]));
  return new Date(Date.UTC(+date.year, date.month - 1, +date.day + orderLeadTime)).toISOString().slice(0, 10);
}

function displayOrderDate(date) {
  return orderDateFormat.format(new Date(date + "T00:00:00Z"));
}

function whatsappOrder(lines, { name, date, mode, area, other }) {
  const greeting = name ? "Olá, sou " + name + "! Gostaria de fazer uma encomenda." : "Olá! Gostaria de fazer uma encomenda.";
  const items = lines.map(line => {
    const product = products.get(line.id);
    const option = product.own ? (line.variant === "own" ? " (na minha tábua)" : " (completa)") : "";
    const price = unitPrice(line);
    const amount = money.format(line.quantity * price);
    const pricing = line.quantity > 1 ? money.format(price) + " cada · " + amount : amount;
    return "• " + line.quantity + " × *" + product.name + "*" + option + " — " + pricing;
  });
  const order = ["*Itens da encomenda*", ...items];
  if (lines.length > 1) {
    const productsTotal = lines.reduce((sum, line) => sum + line.quantity * unitPrice(line), 0);
    order.push("*Subtotal dos produtos:* " + money.format(productsTotal));
  }
  const options = { pickup: "Retirada", delivery: "Entrega", later: "A combinar" };
  const shipping = [
    "*Data desejada:* " + displayOrderDate(date),
    "*Recebimento:* " + options[mode]
  ];
  if (area && mode !== "pickup") shipping.push((other ? "*Localidade:* " : "*Bairro:* ") + area);
  if (mode === "pickup") {
    shipping.push("*Horário e local da retirada:* a combinar");
  } else if (mode === "delivery") {
    shipping.push("*Frete:* a consultar" + (area ? "" : " conforme a localidade"));
  }
  const parts = [greeting, order.join("\n"), shipping.join("\n"), "Podem confirmar a disponibilidade para essa data?"];
  return whatsappBase + encodeURIComponent(parts.join("\n\n"));
}

function refreshOrder() {
  const variant = modalContent.querySelector('input[value="own"]:checked') ? "own" : "standard";
  const line = { id: activeProduct.id, variant, quantity: 1 };
  modalContent.querySelector("#product-price").textContent = money.format(unitPrice(line));
}

function showProduct(product) {
  activeProduct = product;
  const options = product.own ? `<fieldset class="options product-options"><legend>Escolha a montagem</legend>
    <label><input type="radio" name="mount" value="complete" checked><span>Completa</span><strong>${money.format(product.price)}</strong></label>
    <label><input type="radio" name="mount" value="own"><span>Na sua tábua</span><strong>${money.format(product.own)}</strong></label></fieldset>` : "";
  const photo = product.photo || "assets/" + product.id + ".webp";
  const questionLink = whatsappBase + encodeURIComponent("Olá! Gostaria de saber mais sobre " + product.name + ".");
  const preview = `<picture><source media="(max-width: 640px), (max-width: 940px) and (max-height: 520px)" srcset="assets/${product.id}-224.webp"><img class="modal-image" src="${photo}" alt=""></picture>`;
  const entries = product.ingredients.map(([label, value]) => `<dt>${label}</dt><dd>${value}</dd>`).join("");
  modalContent.innerHTML = `<div class="modal-grid">
    <button class="photo-trigger" type="button" aria-haspopup="dialog" aria-label="Ver foto inteira de ${product.name}">${preview}<span><svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><use href="#i-expand"/></svg><span>Ver foto inteira</span></span></button>
    <div class="product-heading"><p class="modal-meta">${catalog.groups[product.group]} · ${product.size}</p><h2 id="product-title">${product.name}</h2></div>
    <div class="modal-text"><p class="product-intro">${product.summary}</p>${options}
      <details class="ingredient-details" ${compactScreen.matches ? "" : "open"}><summary>Ingredientes e detalhes</summary><dl class="ingredients">${entries}</dl><p class="included">${product.includes}</p></details>
      <p class="reserve-note">Encomendas com pelo menos 2 dias de antecedência.</p>
      <a class="product-order" href="${questionLink}" target="_blank" rel="noopener noreferrer">Tirar dúvidas no WhatsApp</a></div></div>
    <div class="product-purchase"><div><span>Valor unitário</span><strong id="product-price" aria-live="polite"></strong></div><button type="button" class="button wine add-to-cart" aria-label="Adicionar ao carrinho"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="#i-bag"/></svg><span class="action-long">Adicionar ao carrinho</span><span class="action-short">Adicionar</span></button></div>`;
  refreshOrder();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
modalContent.addEventListener("change", refreshOrder);

const cartDialog = document.querySelector("#cart-dialog");
const cartList = document.querySelector("#cart-lines");
const customerName = document.querySelector("#customer-name");
const neighborhood = document.querySelector("#neighborhood");
const otherArea = document.querySelector("#other-area");
const orderDate = document.querySelector("#order-date");
const dateHint = document.querySelector("#date-hint");
const dateError = document.querySelector("#date-error");
const checkoutButton = document.querySelector("#checkout-link");
const mobileBasket = document.querySelector(".mobile-basket");
const cartStorageKey = "portaria-dos-queijos:carrinho:v1";
let cart = readCart();

function readCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(cartStorageKey) || "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter(line => {
      const product = products.get(line?.id);
      const validOption = line?.variant === "standard" || (product?.own && line.variant === "own");
      return product && validOption && Number.isSafeInteger(line.quantity) && line.quantity > 0;
    });
  } catch {
    return [];
  }
}

function unitPrice(line) {
  const product = products.get(line.id);
  return line.variant === "own" ? product.own : product.price;
}
function variantLabel(line) {
  if (!products.get(line.id).own) return "";
  return line.variant === "own" ? "Na sua tábua" : "Completa";
}
function subtotal() {
  return cart.reduce((total, line) => total + unitPrice(line) * line.quantity, 0);
}
function saveCart() {
  try { localStorage.setItem(cartStorageKey, JSON.stringify(cart)); }
  catch { /* O pedido continua disponível na aba quando o armazenamento está bloqueado. */ }
  renderCart();
}

function validateOrderDate(showMissing = false) {
  const earliest = earliestOrderDate();
  orderDate.min = earliest;
  dateHint.textContent = "Antecedência mínima de 2 dias. A partir de " + displayOrderDate(earliest) + ".";
  let error = "";
  if (orderDate.validity.badInput) {
    error = "Informe uma data válida.";
  } else if (orderDate.validity.rangeUnderflow) {
    error = "Essa data está muito próxima. Escolha " + displayOrderDate(earliest) + " ou depois.";
  } else if (showMissing && !orderDate.value) {
    error = "Escolha a data desejada para enviar o pedido.";
  }
  dateError.textContent = error;
  dateError.hidden = !error;
  orderDate.setAttribute("aria-invalid", String(Boolean(error)));
  return orderDate.validity.valid;
}

function updateCheckout() {
  const mode = document.querySelector('input[name="fulfillment"]:checked').value;
  const pickup = mode === "pickup";
  document.querySelector("#delivery-fields").hidden = pickup;
  document.querySelector("#other-area-field").hidden = neighborhood.value !== "other";
  const notes = {
    pickup: "Retirada a combinar pelo WhatsApp. Sem taxa de entrega.",
    delivery: "Frete a consultar conforme a localidade. O subtotal inclui apenas os produtos.",
    later: "Entrega em Maceió ou retirada. O frete é consultado conforme a localidade."
  };
  document.querySelector("#shipping-note").textContent = notes[mode];
  const name = customerName.value.trim();
  const area = neighborhood.value === "other" ? otherArea.value.trim() : neighborhood.value;
  const overview = [name, { pickup: "Retirada", delivery: "Entrega", later: "A combinar" }[mode]];
  if (!pickup && area) overview.push(area);
  if (!name && !area && mode === "later") overview.push("Dados opcionais");
  document.querySelector("#checkout-overview").textContent = overview.filter(Boolean).join(" · ");
  return { name, mode, area, other: neighborhood.value === "other" };
}
function renderCart() {
  const count = cart.reduce((sum, line) => sum + line.quantity, 0);
  const countLabel = count === 1 ? "1 item" : count + " itens";
  const total = money.format(subtotal());
  const empty = cart.length === 0;
  document.querySelectorAll("[data-open-cart]").forEach(button => button.setAttribute("aria-label", "Abrir carrinho, " + countLabel));
  document.querySelector(".cart-count").textContent = count;
  mobileBasket.hidden = empty;
  document.body.classList.toggle("has-items", !empty);
  document.querySelector("#bar-quantity").textContent = "· " + countLabel;
  document.querySelector("#bar-subtotal").textContent = total;
  document.querySelector("#cart-subtotal").textContent = total;
  document.querySelector("#cart-empty").hidden = !empty;
  document.querySelector("#cart-filled").hidden = empty;
  document.querySelector("#cart-summary").hidden = empty;
  cartList.innerHTML = cart.map((line, index) => {
    const product = products.get(line.id);
    const variant = variantLabel(line);
    const name = product.name + (variant ? " (" + variant + ")" : "");
    return `<li class="cart-line"><img src="assets/${line.id}-224.webp" width="67" height="67" alt="">
      <div class="line-content"><strong class="line-name">${product.name}</strong><div class="line-meta">${variant ? variant + " · " : ""}${money.format(unitPrice(line))} por unidade</div>
        <div class="line-controls"><div class="quantity-control"><button type="button" data-delta="-1" data-index="${index}" aria-label="Diminuir quantidade de ${name}" ${line.quantity === 1 ? "disabled" : ""}>−</button><span aria-label="Quantidade">${line.quantity}</span><button type="button" data-delta="1" data-index="${index}" aria-label="Aumentar quantidade de ${name}">+</button></div>
        <button type="button" class="edit-line" data-edit="${index}" aria-label="Editar ${name}" aria-haspopup="dialog">Editar</button>
        <button type="button" class="remove-item" data-remove="${index}" aria-label="Remover ${name}">Remover</button></div></div>
      <div class="line-total"><small>Subtotal</small><strong>${money.format(unitPrice(line) * line.quantity)}</strong></div></li>`;
  }).join("");
  updateCheckout();
  validateOrderDate();
}
function announce(message) {
  document.querySelector("#cart-status").textContent = message;
}

cartList.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.hasAttribute("data-edit")) {
    const line = cart[Number(button.dataset.edit)];
    openLayer({ type: "edit", id: line.id, variant: line.variant });
    return;
  }
  const index = Number(button.dataset.remove ?? button.dataset.index);
  const line = cart[index];
  if (!line) return;
  const removing = button.hasAttribute("data-remove");
  if (removing) {
    cart.splice(index, 1);
  } else {
    line.quantity += Number(button.dataset.delta);
  }
  saveCart();
  const nextButton = removing
    ? cartList.querySelector('[data-remove="' + Math.min(index, cart.length - 1) + '"]')
    : cartList.querySelector('[data-index="' + index + '"][data-delta="' + button.dataset.delta + '"]:not(:disabled)') || cartList.querySelector('[data-index="' + index + '"][data-delta="1"]');
  (nextButton || document.querySelector("#cart-empty [data-shop]")).focus({ preventScroll: true });
  announce(removing ? "Produto removido." : "Quantidade atualizada para " + line.quantity + ".");
});
document.querySelector(".checkout-fields").addEventListener("input", updateCheckout);
document.querySelector(".checkout-fields").addEventListener("change", updateCheckout);
orderDate.addEventListener("focus", () => validateOrderDate(orderDate.getAttribute("aria-invalid") === "true"));
orderDate.addEventListener("input", () => validateOrderDate());
orderDate.addEventListener("change", () => validateOrderDate());
checkoutButton.addEventListener("click", () => {
  if (!cart.length) return;
  if (!validateOrderDate(true)) {
    orderDate.focus();
    return;
  }
  const url = whatsappOrder(cart, { ...updateCheckout(), date: orderDate.value });
  window.open(url, "_blank", "noopener,noreferrer");
});
window.addEventListener("storage", event => {
  if (event.key === cartStorageKey || event.key === null) {
    cart = readCart();
    renderCart();
    if (editDialog.open) dismissLayer();
  }
});

function syncDialogs() {
  if (location.hash === "#catalogo") {
    history.replaceState(history.state, "", "#cardapio");
    document.getElementById("cardapio").scrollIntoView();
  }
  const product = products.get(location.hash.replace(/^#produto\//, ""));
  const isCart = location.hash === "#carrinho";
  if (!product && dialog.open) dialog.close();
  if (!isCart && cartDialog.open) cartDialog.close();
  if (product && (!dialog.open || activeProduct?.id !== product.id)) showProduct(product);
  if (isCart && !cartDialog.open) {
    renderCart();
    cartDialog.showModal();
    cartDialog.querySelector(".cart-body").scrollTop = 0;
    cartDialog.querySelector(".cart-close").focus({ preventScroll: true });
  }
  syncLayer();
}
function openCart(fromProduct = false) {
  if (!fromProduct) returnFocus = document.activeElement;
  toggleMenu(false);
  if (fromProduct) history.replaceState(history.state, "", "#carrinho");
  else history.pushState({ shopDialog: true }, "", "#carrinho");
  syncDialogs();
}
function continueShopping() {
  history.replaceState(null, "", "#cardapio");
  syncDialogs();
  const catalogSection = document.querySelector("#cardapio");
  catalogSection.setAttribute("tabindex", "-1");
  catalogSection.focus({ preventScroll: true });
  catalogSection.scrollIntoView();
}
function dismissDialog() {
  if (history.state?.shopDialog) history.back();
  else continueShopping();
}
cards.forEach(card => {
  const link = card.querySelector("a");
  link.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    returnFocus = link;
    history.pushState({ shopDialog: true }, "", link.hash);
    syncDialogs();
  });
});
modalContent.addEventListener("click", event => {
  if (event.target.closest(".photo-trigger")) {
    openLayer({ type: "photo", id: activeProduct.id });
    return;
  }
  if (!event.target.closest(".add-to-cart")) return;
  const id = activeProduct.id;
  const variant = modalContent.querySelector('input[value="own"]:checked') ? "own" : "standard";
  const line = cart.find(item => item.id === id && item.variant === variant);
  if (line) line.quantity += 1;
  else cart.push({ id, variant, quantity: 1 });
  saveCart();
  announce(activeProduct.name + " adicionado ao carrinho.");
  if (compactScreen.matches) {
    dismissDialog();
    const barQuantity = document.querySelector("#bar-quantity");
    const countLabel = barQuantity.textContent;
    clearTimeout(feedbackTimer);
    barQuantity.textContent = "· Adicionado ✓";
    feedbackTimer = setTimeout(() => {
      if (barQuantity.textContent === "· Adicionado ✓") barQuantity.textContent = countLabel;
    }, 1900);
  } else {
    openCart(true);
  }
});
document.querySelectorAll("[data-open-cart]").forEach(button => button.addEventListener("click", () => openCart()));
document.querySelectorAll("[data-shop]").forEach(button => button.addEventListener("click", continueShopping));
document.querySelector(".close-modal").addEventListener("click", dismissDialog);
document.querySelector(".cart-close").addEventListener("click", dismissDialog);
for (const panel of [dialog, cartDialog]) {
  panel.addEventListener("cancel", event => { event.preventDefault(); dismissDialog(); });
  panel.addEventListener("click", event => {
    if (event.target !== panel) return;
    const box = panel.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dismissDialog();
  });
  panel.addEventListener("close", () => {
    if (!dialog.open && !cartDialog.open && location.hash !== "#cardapio" && returnFocus?.isConnected) {
      returnFocus.focus({ preventScroll: true });
    }
  });
}

const photoDialog = document.querySelector("#photo-dialog");
const fullPhoto = document.querySelector("#full-photo");
const editDialog = document.querySelector("#edit-dialog");
const editForm = document.querySelector("#line-form");
const editProduct = document.querySelector("#edit-product");
const editQuantity = document.querySelector("#edit-quantity");
const editMount = document.querySelector("#edit-mount");
let editReturnItem;

function openLayer(layer) {
  history.pushState({ ...history.state, layer }, "", location.href);
  syncLayer();
}
function dismissLayer() {
  if (history.state?.layer) history.back();
}
function findLine(id, variant) {
  return cart.find(line => line.id === id && line.variant === variant);
}
function syncLayer() {
  const layer = history.state?.layer;
  const photo = dialog.open && layer?.type === "photo" && layer.id === activeProduct.id;
  const line = cartDialog.open && layer?.type === "edit" && findLine(layer.id, layer.variant);
  if (!photo && photoDialog.open) photoDialog.close();
  if (!line && editDialog.open) editDialog.close();
  if (photo && !photoDialog.open) {
    document.querySelector("#photo-title").textContent = activeProduct.name;
    fullPhoto.alt = "Foto inteira de " + activeProduct.name;
    fullPhoto.src = activeProduct.fullPhoto || "assets/" + activeProduct.id + ".webp";
    photoDialog.showModal();
  }
  if (line && !editDialog.open) {
    editReturnItem = line;
    editProduct.value = line.id;
    editForm.elements["edit-variant"].value = line.variant;
    editQuantity.value = line.quantity;
    editForm.querySelector('[type="submit"]').disabled = false;
    updateEditPreview();
    editDialog.showModal();
  }
}

function updateEditPreview() {
  const product = products.get(editProduct.value);
  editMount.hidden = !product.own;
  editMount.disabled = !product.own;
  document.querySelector("#edit-standard-price").textContent = money.format(product.price);
  document.querySelector("#edit-own-price").textContent = product.own ? money.format(product.own) : "";
  const variant = product.own ? editForm.elements["edit-variant"].value : "standard";
  const unit = unitPrice({ id: product.id, variant });
  const quantity = editQuantity.valueAsNumber;
  const valid = Number.isSafeInteger(quantity) && quantity > 0;
  editQuantity.setCustomValidity(valid ? "" : "Informe uma quantidade inteira maior que zero.");
  document.querySelector("#edit-minus").disabled = !(quantity > 1);
  document.querySelector("#edit-unit").textContent = money.format(unit);
  document.querySelector("#edit-line-total").textContent = valid ? money.format(unit * quantity) : "—";
}
editForm.addEventListener("input", event => {
  if (event.target === editProduct) editForm.elements["edit-variant"].value = "standard";
  updateEditPreview();
});
for (const [selector, delta] of [["#edit-minus", -1], ["#edit-plus", 1]]) {
  document.querySelector(selector).addEventListener("click", () => {
    editQuantity.value = Math.max(1, (editQuantity.valueAsNumber || 0) + delta);
    updateEditPreview();
  });
}
editForm.addEventListener("submit", event => {
  event.preventDefault();
  const layer = history.state?.layer;
  if (layer?.type !== "edit" || !editForm.reportValidity()) return;
  const original = findLine(layer.id, layer.variant);
  if (!original) { dismissLayer(); return; }
  const id = editProduct.value;
  const variant = products.get(id).own ? editForm.elements["edit-variant"].value : "standard";
  const quantity = editQuantity.valueAsNumber;
  const existing = findLine(id, variant);
  if (existing && existing !== original) {
    existing.quantity += quantity;
    cart.splice(cart.indexOf(original), 1);
    editReturnItem = existing;
  } else {
    Object.assign(original, { id, variant, quantity });
    editReturnItem = original;
  }
  editForm.querySelector('[type="submit"]').disabled = true;
  saveCart();
  announce("Alterações salvas. Subtotal dos produtos: " + money.format(subtotal()) + ".");
  dismissLayer();
});
editDialog.addEventListener("close", () => {
  if (!cartDialog.open || !editReturnItem) return;
  const index = cart.indexOf(editReturnItem);
  (cartList.querySelector('[data-edit="' + index + '"]') || cartDialog.querySelector(".cart-close")).focus({ preventScroll: true });
});
document.querySelector(".cancel-edit").addEventListener("click", dismissLayer);
for (const panel of [editDialog, photoDialog]) {
  panel.querySelector(".layer-close").addEventListener("click", dismissLayer);
  panel.addEventListener("cancel", event => { event.preventDefault(); dismissLayer(); });
  panel.addEventListener("click", event => {
    if (event.target !== panel) return;
    const box = panel.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dismissLayer();
  });
}
window.addEventListener("popstate", syncDialogs);
window.addEventListener("hashchange", syncDialogs);
renderCart();
syncDialogs();
