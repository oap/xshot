const XSHOT_BUTTON_CLASS = "xshot-button";
const XSHOT_BUTTON_ICON_CLASS = "xshot-button__icon";
const XSHOT_SR_CLASS = "xshot-sr";
const XSHOT_INIT_ATTR = "data-xshot-ready";
const XSHOT_WRAPPER_ATTR = "data-xshot-wrapper";

const BUTTON_STATE_LABELS = {
  idle: "Save screenshot",
  busy: "Capturing…",
  done: "Screenshot saved",
  error: "Capture failed. Retry"
};

const svgIcon = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h4.086a1.5 1.5 0 0 1 1.06.44L11.94 5.5H18.5A1.5 1.5 0 0 1 20 7v10a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17V5.5Zm8 3.25a3.25 3.25 0 1 0 0 6.5a3.25 3.25 0 0 0 0-6.5Zm0 1.5a1.75 1.75 0 1 1 0 3.5a1.75 1.75 0 0 1 0-3.5Z" />
  </svg>
`;

function createButton() {
  const button = document.createElement("button");
  button.className = XSHOT_BUTTON_CLASS;
  button.type = "button";
  button.dataset.xshotState = "idle";
  button.setAttribute("aria-label", BUTTON_STATE_LABELS.idle);
  button.setAttribute("title", BUTTON_STATE_LABELS.idle);
  button.innerHTML = `
    <span class="${XSHOT_BUTTON_ICON_CLASS}" aria-hidden="true">${svgIcon}</span>
    <span class="${XSHOT_SR_CLASS}">${BUTTON_STATE_LABELS.idle}</span>
  `;
  return button;
}

function findTweetActionBar(article) {
  return article.querySelector('[role="group"]');
}

function createActionSlot(actionBar, button) {
  const wrapper = document.createElement("div");
  wrapper.setAttribute(XSHOT_WRAPPER_ATTR, "true");

  const template = actionBar.querySelector(':scope > div');
  if (template) {
    wrapper.className = template.className;
    const innerTemplate = template.firstElementChild;
    if (innerTemplate) {
      const inner = document.createElement(innerTemplate.tagName.toLowerCase());
      inner.className = innerTemplate.className;
      inner.appendChild(button);
      wrapper.appendChild(inner);
      return wrapper;
    }
  }

  wrapper.classList.add("xshot-action-slot");
  wrapper.appendChild(button);
  return wrapper;
}

function markInitialized(article) {
  article.setAttribute(XSHOT_INIT_ATTR, "true");
}

function isInitialized(article) {
  return article.getAttribute(XSHOT_INIT_ATTR) === "true";
}

function injectButton(article) {
  if (!article || isInitialized(article)) {
    return;
  }

  const actionBar = findTweetActionBar(article);
  if (!actionBar) {
    return;
  }

  const button = createButton();
  button.addEventListener("click", () => handleCapture(article, button));

  const slot = createActionSlot(actionBar, button);
  actionBar.appendChild(slot);
  markInitialized(article);
}

async function handleCapture(article, button) {
  if (button.dataset.xshotState === "busy") {
    return;
  }

  const slot = getButtonSlot(button);
  setButtonState(button, "busy");
  toggleSlotVisibility(slot, true, article);

  try {
    article.scrollIntoView({ behavior: "smooth", block: "center" });
    await waitForAnimationFrame();
    await waitForAnimationFrame();
    await waitForImagesToLoad(article);
    const rect = await waitForStableRect(article);

    const response = await chrome.runtime.sendMessage({
      type: "xshot-capture",
      rect: {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height
      },
      devicePixelRatio: window.devicePixelRatio
    });

    if (!response || !response.ok) {
      throw new Error(response?.error || "Capture failed");
    }

  toggleSlotVisibility(slot, false);
    await copyToClipboard(response.dataUrl);
    await flashState(button, "done");
  } catch (error) {
    console.error("XShot capture error", error);
  toggleSlotVisibility(slot, false);
    await flashState(button, "error");
  }
}

function setButtonState(button, state) {
  const label = BUTTON_STATE_LABELS[state] || BUTTON_STATE_LABELS.idle;
  button.dataset.xshotState = state;
  button.classList.toggle("xshot-button--busy", state === "busy");
  button.classList.toggle("xshot-button--error", state === "error");
  button.classList.toggle("xshot-button--success", state === "done");
  button.setAttribute("aria-label", label);
  button.setAttribute("title", label);
  const sr = button.querySelector(`.${XSHOT_SR_CLASS}`);
  if (sr) {
    sr.textContent = label;
  }
}

async function flashState(button, state) {
  setButtonState(button, state);
  await delay(state === "error" ? 1800 : 1200);
  setButtonState(button, "idle");
}

function getButtonSlot(button) {
  return button.closest(`[${XSHOT_WRAPPER_ATTR}]`);
}

function toggleSlotVisibility(slot, hidden, article) {
  if (!slot || !(slot instanceof HTMLElement)) {
    return;
  }

  const button = slot.querySelector(`.${XSHOT_BUTTON_CLASS}`);

  if (hidden) {
    const color = article instanceof HTMLElement ? getComputedStyle(article).backgroundColor : "transparent";
    slot.setAttribute("data-xshot-hidden", "true");
    slot.style.setProperty("--xshot-slot-bg", color);
    slot.style.backgroundColor = color;
    if (button instanceof HTMLElement) {
      button.style.visibility = "hidden";
    }
  } else {
    slot.removeAttribute("data-xshot-hidden");
    slot.style.removeProperty("--xshot-slot-bg");
    slot.style.backgroundColor = "";
    if (button instanceof HTMLElement) {
      button.style.visibility = "";
    }
  }
}

async function copyToClipboard(dataUrl) {
  if (!navigator.clipboard || !window.ClipboardItem) {
    return;
  }
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  await navigator.clipboard.write([
    new ClipboardItem({
      [blob.type]: blob
    })
  ]);
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function waitForAnimationFrame() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

async function waitForImagesToLoad(scope, timeout = 1000) {
  const images = Array.from(scope.querySelectorAll?.("img") ?? []).filter((img) => !img.complete);
  if (!images.length) {
    return;
  }

  const listeners = images.map((img) =>
    new Promise((resolve) => {
      const done = () => {
        img.removeEventListener("load", done);
        img.removeEventListener("error", done);
        resolve();
      };
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
    })
  );

  await Promise.race([
    Promise.allSettled(listeners),
    delay(timeout)
  ]);
}

async function waitForStableRect(element, options = {}) {
  const tolerance = options.tolerance ?? 0.5;
  const requiredStableFrames = options.requiredStableFrames ?? 3;
  const maxFrames = options.maxFrames ?? 20;

  let lastRect = element.getBoundingClientRect();
  let stableCount = 0;

  for (let frame = 0; frame < maxFrames; frame++) {
    await waitForAnimationFrame();
    const rect = element.getBoundingClientRect();

    if (isWithinTolerance(rect, lastRect, tolerance)) {
      stableCount += 1;
      if (stableCount >= requiredStableFrames) {
        return rect;
      }
    } else {
      stableCount = 0;
    }

    lastRect = rect;
  }

  return lastRect;
}

function isWithinTolerance(nextRect, prevRect, tolerance) {
  return (
    Math.abs(nextRect.top - prevRect.top) <= tolerance &&
    Math.abs(nextRect.left - prevRect.left) <= tolerance &&
    Math.abs(nextRect.width - prevRect.width) <= tolerance &&
    Math.abs(nextRect.height - prevRect.height) <= tolerance
  );
}

function hydrateExistingTweets() {
  const articles = document.querySelectorAll('article[data-testid="tweet"]');
  articles.forEach((article) => injectButton(article));
}

function observeNewTweets() {
  const timeline = document.body;
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      mutation.addedNodes.forEach((node) => {
        if (!(node instanceof HTMLElement)) {
          return;
        }
        if (node.matches?.('article[data-testid="tweet"]')) {
          injectButton(node);
        } else {
          node.querySelectorAll?.('article[data-testid="tweet"]').forEach((article) => {
            injectButton(article);
          });
        }
      });
    }
  });

  observer.observe(timeline, { childList: true, subtree: true });
}

hydrateExistingTweets();
observeNewTweets();
