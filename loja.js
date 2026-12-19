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
let selectedSlide = 0;
const whatsappBase = "https://wa.me/5582999802770?text=";
const orderLeadTime = 2;
const orderCutoffHour = 12;
const maceioDate = new Intl.DateTimeFormat("en", {
  timeZone: "America/Maceio",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23"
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

function orderDateBounds(now = new Date()) {
  const parts = Object.fromEntries(maceioDate.formatToParts(now).map(({ type, value }) => [type, value]));
  const todayDate = new Date(Date.UTC(+parts.year, parts.month - 1, +parts.day));
  const today = todayDate.toISOString().slice(0, 10);
  const hour = Number(parts.hour) % 24;
  const afterCutoff = hour >= orderCutoffHour;
  todayDate.setUTCDate(todayDate.getUTCDate() + orderLeadTime + (afterCutoff ? 1 : 0));
  return { today, earliest: todayDate.toISOString().slice(0, 10), afterCutoff };
}

function displayOrderDate(date) {
  return orderDateFormat.format(new Date(date + "T00:00:00Z"));
}

function whatsappOrder(lines, { name, date, mode, area, other }) {
  const greeting = name ? "Olá, sou " + name + "! Gostaria de solicitar a reserva dos itens abaixo." : "Olá! Gostaria de solicitar a reserva dos itens abaixo.";
  const items = lines.map(line => {
    const product = products.get(line.id);
    const option = product.own ? (line.variant === "own" ? " (na minha tábua)" : " (completa)") : "";
    const price = unitPrice(line);
    const amount = money.format(line.quantity * price);
    const pricing = line.quantity > 1 ? money.format(price) + " cada · " + amount : amount;
    return "• " + line.quantity + " × *" + product.name + "*" + option + " — " + pricing;
  });
  const order = ["*Itens da reserva*", ...items];
  if (lines.length > 1) {
    const productsTotal = lines.reduce((sum, line) => sum + line.quantity * unitPrice(line), 0);
    order.push("*Subtotal dos produtos:* " + money.format(productsTotal));
  }
  const options = { pickup: "Retirada", delivery: "Entrega", later: "A combinar" };
  const shipping = [];
  if (date) shipping.push("*Data desejada:* " + displayOrderDate(date));
  shipping.push("*Recebimento:* " + options[mode]);
  if (area && mode === "delivery") shipping.push((other ? "*Localidade:* " : "*Bairro:* ") + area);
  if (mode === "pickup") {
    shipping.push("*Horário e local da retirada:* a combinar");
  } else if (mode === "delivery") {
    shipping.push("*Frete:* a consultar" + (area ? "" : " conforme a localidade"));
  }
  const question = date
    ? "Podem confirmar a disponibilidade para essa data?"
    : "Podem me informar a disponibilidade?";
  const parts = [greeting, order.join("\n"), shipping.join("\n"), question];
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
  const mobileSource = product.photo ? "" : `<source media="(max-width: 640px), (max-width: 940px) and (max-height: 520px)" srcset="assets/${product.id}-480.webp">`;
  const preview = `<picture>${mobileSource}<img class="modal-image" src="${photo}" alt=""></picture>`;
  const entries = product.ingredients.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("");
  modalContent.innerHTML = `<div class="modal-grid">
    <button class="photo-trigger" type="button" aria-haspopup="dialog" aria-label="Ver foto inteira de ${product.name}">${preview}<span><svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><use href="#i-expand"/></svg><span>Ampliar foto</span></span></button>
    <div class="product-heading"><p class="modal-meta">${catalog.groups[product.group]} · ${product.size}</p><h2 id="product-title">${product.name}</h2></div>
    <div class="modal-text">${options}
      <section class="product-ingredients" aria-labelledby="product-ingredients-title">
        <h3 id="product-ingredients-title">Ingredientes</h3>
        <dl class="ingredients">${entries}</dl>
      </section>
      <div class="included"><h3>O que acompanha</h3><p>${product.includes}</p></div>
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

function updateOrderDate(showIncomplete = true) {
  const { today, earliest } = orderDateBounds();
  if (orderDate.min !== earliest) orderDate.min = earliest;
  const value = orderDate.value;
  const yearMatch = /^(\d{4})-\d{2}-\d{2}$/.exec(value);
  const year = yearMatch ? Number(yearMatch[1]) : 0;
  const isInvalid = orderDate.validity.badInput || (Boolean(value) && (!yearMatch || year < 1000));
  const hasDate = Boolean(value || orderDate.validity.badInput);
  if (orderDate.hasAttribute("data-has-date") !== hasDate) {
    orderDate.toggleAttribute("data-has-date", hasDate);
  }
  const hint = "Encomendas a partir de " + displayOrderDate(earliest) + ".";
  if (dateHint.textContent !== hint) dateHint.textContent = hint;
  let error = "";
  if (isInvalid) {
    if (showIncomplete) {
      error = "Escolha uma data válida ou combine a data pelo WhatsApp.";
    }
  } else if (orderDate.validity.rangeUnderflow) {
    if (value < today) {
      error = "Essa data já passou. Escolha " + displayOrderDate(earliest) + " ou depois, ou combine a data pelo WhatsApp.";
    } else {
      error = "Essa data está muito próxima. Escolha " + displayOrderDate(earliest) + " ou depois, ou combine a data pelo WhatsApp.";
    }
  }
  if (dateError.textContent !== error) dateError.textContent = error;
  if (dateError.hidden !== !error) dateError.hidden = !error;
  const invalidAttr = String(Boolean(error));
  if (orderDate.getAttribute("aria-invalid") !== invalidAttr) {
    orderDate.setAttribute("aria-invalid", invalidAttr);
  }
  return !isInvalid && orderDate.validity.valid ? value : "";
}

function updateCheckout() {
  const mode = document.querySelector('input[name="fulfillment"]:checked').value;
  const delivery = mode === "delivery";
  document.querySelector("#delivery-fields").hidden = !delivery;
  document.querySelector("#other-area-field").hidden = neighborhood.value !== "other";
  const notes = {
    pickup: "Local e horário a combinar pelo WhatsApp.",
    delivery: "Frete a consultar conforme a localidade.",
    later: ""
  };
  const note = document.querySelector("#shipping-note");
  note.textContent = notes[mode];
  note.hidden = !notes[mode];
  const name = customerName.value.trim();
  const area = neighborhood.value === "other" ? otherArea.value.trim() : neighborhood.value;
  return { name, mode, area: delivery ? area : "", other: neighborhood.value === "other" };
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
    const meta = [variant, line.quantity > 1 ? money.format(unitPrice(line)) + " por unidade" : ""].filter(Boolean).join(" · ");
    return `<li class="cart-line"><img src="assets/${line.id}-224.webp" width="67" height="67" alt="">
      <div class="line-content"><strong class="line-name">${product.name}</strong><div class="line-meta">${meta}</div>
        <div class="line-controls"><div class="quantity-control"><button type="button" data-delta="-1" data-index="${index}" aria-label="Diminuir quantidade de ${name}" ${line.quantity === 1 ? "disabled" : ""}>−</button><span aria-label="Quantidade">${line.quantity}</span><button type="button" data-delta="1" data-index="${index}" aria-label="Aumentar quantidade de ${name}">+</button></div>

        <button type="button" class="remove-item" data-remove="${index}" aria-label="Remover ${name}" title="Remover item">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
            <use href="#i-x"/>
          </svg>
        </button></div></div>
      <div class="line-total"><strong>${money.format(unitPrice(line) * line.quantity)}</strong></div></li>`;
  }).join("");
  updateCheckout();
  updateOrderDate();
}
function announce(message) {
  document.querySelector("#cart-status").textContent = message;
}

cartList.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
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
orderDate.addEventListener("focus", () => updateOrderDate(orderDate.getAttribute("aria-invalid") === "true"));
orderDate.addEventListener("input", () => updateOrderDate(false));
orderDate.addEventListener("change", () => updateOrderDate(false));
orderDate.addEventListener("blur", () => updateOrderDate(true));
checkoutButton.addEventListener("click", () => {
  if (!cart.length) return;
  const url = whatsappOrder(cart, { ...updateCheckout(), date: updateOrderDate() });
  window.open(url, "_blank", "noopener,noreferrer");
});
window.addEventListener("storage", event => {
  if (event.key === cartStorageKey || event.key === null) {
    cart = readCart();
    renderCart();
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
  syncPhoto();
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
    openPhoto();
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
  openCart(true);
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

function openPhoto() {
  const layer = { type: "photo", id: activeProduct.id };
  history.pushState({ ...history.state, layer }, "", location.href);
  syncPhoto();
}

function dismissPhoto() {
  if (history.state?.layer?.type === "photo") history.back();
}

function syncPhoto() {
  const layer = history.state?.layer;
  const show = dialog.open && layer?.type === "photo" && layer.id === activeProduct.id;
  if (!show && photoDialog.open) photoDialog.close();
  if (show && !photoDialog.open) {
    document.querySelector("#photo-title").textContent = activeProduct.name;
    fullPhoto.alt = "Foto inteira de " + activeProduct.name;
    fullPhoto.src = activeProduct.fullPhoto || "assets/" + activeProduct.id + ".webp";
    photoDialog.showModal();
  }
}

photoDialog.querySelector(".layer-close").addEventListener("click", dismissPhoto);
photoDialog.addEventListener("cancel", event => {
  event.preventDefault();
  dismissPhoto();
});
photoDialog.addEventListener("click", event => {
  if (event.target !== photoDialog) return;
  const box = photoDialog.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dismissPhoto();
});
window.addEventListener("popstate", syncDialogs);
window.addEventListener("hashchange", syncDialogs);
renderCart();
syncDialogs();
