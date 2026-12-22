const VOID_ELEMENTS = new Set(["input", "img", "br", "hr", "meta", "link"]);

export class MiniEvent {
  constructor(type, options = {}) {
    this.type = type;
    this.bubbles = Boolean(options.bubbles);
    this.cancelable = Boolean(options.cancelable);
    this.button = typeof options.button === "number" ? options.button : 0;
    this.defaultPrevented = false;
    this.cancelBubble = false;
    this.immediateCancelBubble = false;
    this.target = null;
    this.currentTarget = null;
    this.eventPhase = 0;
    this.timeStamp = Date.now();
  }

  preventDefault() {
    if (this.cancelable) {
      this.defaultPrevented = true;
    }
  }

  stopPropagation() {
    this.cancelBubble = true;
  }

  stopImmediatePropagation() {
    this.cancelBubble = true;
    this.immediateCancelBubble = true;
  }
}

class MiniEventTarget {
  constructor() {
    this._listeners = new Map();
  }

  addEventListener(type, listener, options = false) {
    if (typeof listener !== "function" && (!listener || typeof listener.handleEvent !== "function")) {
      return;
    }
    const capture = typeof options === "boolean" ? options : Boolean(options?.capture);
    const list = this._listeners.get(type) || [];
    const exists = list.some((entry) => entry.listener === listener && entry.capture === capture);
    if (!exists) {
      list.push({ listener, capture });
      this._listeners.set(type, list);
    }
  }

  removeEventListener(type, listener, options = false) {
    const capture = typeof options === "boolean" ? options : Boolean(options?.capture);
    const list = this._listeners.get(type);
    if (!list) return;
    const next = list.filter((entry) => !(entry.listener === listener && entry.capture === capture));
    if (next.length > 0) {
      this._listeners.set(type, next);
    } else {
      this._listeners.delete(type);
    }
  }

  _invokeListeners(event, capturePhase) {
    const list = this._listeners.get(event.type);
    if (!list || list.length === 0) return;
    event.currentTarget = this;
    for (const entry of [...list]) {
      if (entry.capture !== capturePhase) continue;
      if (typeof entry.listener === "function") {
        entry.listener.call(this, event);
      } else {
        entry.listener.handleEvent(event);
      }
      if (event.immediateCancelBubble) break;
    }
  }
}

export class MiniNode extends MiniEventTarget {
  constructor(nodeType, ownerDocument) {
    super();
    this.nodeType = nodeType;
    this.ownerDocument = ownerDocument;
    this.parentNode = null;
    this.childNodes = [];
  }

  get firstChild() {
    return this.childNodes[0] || null;
  }

  get lastChild() {
    return this.childNodes[this.childNodes.length - 1] || null;
  }

  get previousSibling() {
    if (!this.parentNode) return null;
    const idx = this.parentNode.childNodes.indexOf(this);
    return idx > 0 ? this.parentNode.childNodes[idx - 1] : null;
  }

  get nextSibling() {
    if (!this.parentNode) return null;
    const idx = this.parentNode.childNodes.indexOf(this);
    return idx >= 0 && idx < this.parentNode.childNodes.length - 1
      ? this.parentNode.childNodes[idx + 1]
      : null;
  }

  contains(other) {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  appendChild(child) {
    return this.insertBefore(child, null);
  }

  insertBefore(newNode, refNode) {
    if (newNode.nodeType === 11) {
      for (const child of [...newNode.childNodes]) {
        this.insertBefore(child, refNode);
      }
      return newNode;
    }

    if (newNode.parentNode) {
      newNode.parentNode.removeChild(newNode);
    }

    newNode.parentNode = this;
    if (!refNode) {
      this.childNodes.push(newNode);
      return newNode;
    }

    const idx = this.childNodes.indexOf(refNode);
    if (idx === -1) {
      this.childNodes.push(newNode);
    } else {
      this.childNodes.splice(idx, 0, newNode);
    }
    return newNode;
  }

  removeChild(child) {
    const idx = this.childNodes.indexOf(child);
    if (idx !== -1) {
      this.childNodes.splice(idx, 1);
      child.parentNode = null;
    }
    return child;
  }

  get textContent() {
    return this.childNodes.map((child) => child.textContent).join("");
  }

  set textContent(value) {
    for (const child of [...this.childNodes]) {
      child.parentNode = null;
    }
    this.childNodes = [];
    if (value !== null && value !== undefined && String(value) !== "") {
      this.appendChild(this.ownerDocument.createTextNode(String(value)));
    }
  }

  dispatchEvent(event) {
    event.target = this;
    const path = [];
    let cur = this;
    while (cur) {
      path.push(cur);
      cur = cur.parentNode;
    }
    if (this.ownerDocument && path[path.length - 1] !== this.ownerDocument) {
      path.push(this.ownerDocument);
    }
    if (this.ownerDocument?.defaultView) {
      path.push(this.ownerDocument.defaultView);
    }

    for (let i = path.length - 1; i >= 1; i -= 1) {
      if (event.cancelBubble) break;
      event.eventPhase = 1;
      path[i]._invokeListeners(event, true);
    }

    if (!event.cancelBubble) {
      event.eventPhase = 2;
      this._invokeListeners(event, true);
      if (!event.immediateCancelBubble) {
        this._invokeListeners(event, false);
      }
    }

    if (event.bubbles) {
      for (let i = 1; i < path.length; i += 1) {
        if (event.cancelBubble) break;
        event.eventPhase = 3;
        path[i]._invokeListeners(event, false);
      }
    }

    event.currentTarget = null;
    event.eventPhase = 0;
    return !event.defaultPrevented;
  }
}

export class MiniText extends MiniNode {
  constructor(text, ownerDocument) {
    super(3, ownerDocument);
    this._data = String(text ?? "");
  }

  get nodeValue() {
    return this._data;
  }

  set nodeValue(val) {
    this._data = String(val ?? "");
  }

  get data() {
    return this._data;
  }

  set data(val) {
    this._data = String(val ?? "");
  }

  get textContent() {
    return this._data;
  }

  set textContent(val) {
    this._data = String(val ?? "");
  }
}

export class MiniComment extends MiniNode {
  constructor(text, ownerDocument) {
    super(8, ownerDocument);
    this.data = String(text ?? "");
    this.nodeValue = this.data;
  }

  get textContent() {
    return "";
  }
}

export class MiniDocumentFragment extends MiniNode {
  constructor(ownerDocument) {
    super(11, ownerDocument);
  }
}

export class MiniElement extends MiniNode {
  constructor(tagName, ownerDocument, namespaceURI = "http://www.w3.org/1999/xhtml") {
    super(1, ownerDocument);
    this.localName = String(tagName).toLowerCase();
    this.tagName = String(tagName).toUpperCase();
    this.nodeName = this.tagName;
    this.namespaceURI = namespaceURI;
    this.attributes = new Map();
    this.dataset = {};
    this.style = {
      setProperty: (k, v) => {
        this.style[k] = v;
      },
      removeProperty: (k) => {
        delete this.style[k];
      },
    };
    this._rawValue = "";
    this._rawChecked = false;
  }

  get className() {
    return this.attributes.get("class") || "";
  }

  set className(val) {
    this.setAttribute("class", String(val ?? ""));
  }

  get id() {
    return this.attributes.get("id") || "";
  }

  set id(val) {
    this.setAttribute("id", String(val ?? ""));
  }

  get href() {
    return this.attributes.get("href") || "";
  }

  set href(val) {
    this.setAttribute("href", String(val ?? ""));
  }

  get name() {
    return this.attributes.get("name") || "";
  }

  set name(val) {
    this.setAttribute("name", String(val ?? ""));
  }

  get type() {
    return this.attributes.get("type") || "";
  }

  set type(val) {
    this.setAttribute("type", String(val ?? ""));
  }

  get disabled() {
    return this.attributes.has("disabled");
  }

  set disabled(val) {
    if (val) {
      this.attributes.set("disabled", "");
    } else {
      this.attributes.delete("disabled");
    }
  }

  setAttribute(name, value) {
    const key = String(name);
    const val = String(value ?? "");
    this.attributes.set(key, val);
    if (key === "value") {
      this._rawValue = val;
    } else if (key === "checked") {
      this._rawChecked = true;
    }
  }

  getAttribute(name) {
    const val = this.attributes.get(String(name));
    return val === undefined ? null : val;
  }

  hasAttribute(name) {
    return this.attributes.has(String(name));
  }

  removeAttribute(name) {
    const key = String(name);
    this.attributes.delete(key);
    if (key === "checked") {
      this._rawChecked = false;
    }
  }

  focus() {
    if (this.ownerDocument) {
      this.ownerDocument.activeElement = this;
    }
  }

  blur() {
    if (this.ownerDocument && this.ownerDocument.activeElement === this) {
      this.ownerDocument.activeElement = this.ownerDocument.body;
    }
  }

  click() {
    this.dispatchEvent(new MiniEvent("click", { bubbles: true, cancelable: true, button: 0 }));
  }
}

export class MiniHTMLElement extends MiniElement {}

export class MiniInputElement extends MiniHTMLElement {
  get value() {
    return this._rawValue;
  }

  set value(val) {
    this._rawValue = val === null || val === undefined ? "" : String(val);
  }

  get checked() {
    return Boolean(this._rawChecked);
  }

  set checked(val) {
    this._rawChecked = Boolean(val);
  }
}

export class MiniTextAreaElement extends MiniHTMLElement {
  get value() {
    return this._rawValue;
  }

  set value(val) {
    this._rawValue = val === null || val === undefined ? "" : String(val);
  }
}

export class MiniSelectElement extends MiniHTMLElement {
  get value() {
    return this._rawValue;
  }

  set value(val) {
    this._rawValue = val === null || val === undefined ? "" : String(val);
  }

  get options() {
    return findAll(this, (el) => el.localName === "option");
  }
}

export class MiniOptionElement extends MiniHTMLElement {
  get value() {
    return this.attributes.has("value") ? this.attributes.get("value") : this.textContent;
  }

  set value(val) {
    this.setAttribute("value", String(val ?? ""));
  }

  get selected() {
    return Boolean(this._selected);
  }

  set selected(val) {
    this._selected = Boolean(val);
  }
}
export class MiniIFrameElement extends MiniHTMLElement {}
export class MiniShadowRoot extends MiniNode {}

class MiniDocument extends MiniNode {
  constructor(defaultView) {
    super(9, null);
    this.ownerDocument = this;
    this.defaultView = defaultView;
    this.visibilityState = "visible";
    this.oninput = null;
    this.onchange = null;
    this.onsubmit = null;
    this.onclick = null;
    this.documentElement = this.createElement("html");
    this.head = this.createElement("head");
    this.body = this.createElement("body");
    this.documentElement.appendChild(this.head);
    this.documentElement.appendChild(this.body);
    this.childNodes = [this.documentElement];
    this.documentElement.parentNode = this;
    this.activeElement = this.body;
  }

  createElement(tag) {
    const lower = String(tag).toLowerCase();
    if (lower === "input") return new MiniInputElement(lower, this);
    if (lower === "textarea") return new MiniTextAreaElement(lower, this);
    if (lower === "select") return new MiniSelectElement(lower, this);
    if (lower === "option") return new MiniOptionElement(lower, this);
    return new MiniHTMLElement(lower, this);
  }

  createElementNS(ns, tag) {
    return new MiniHTMLElement(tag, this, ns);
  }

  createTextNode(text) {
    return new MiniText(text, this);
  }

  createComment(text) {
    return new MiniComment(text, this);
  }

  createDocumentFragment() {
    return new MiniDocumentFragment(this);
  }

  getElementById(id) {
    return findFirst(this.documentElement, (el) => el.id === id);
  }
}

export const findAll = (root, predicate) => {
  const results = [];
  const walk = (node) => {
    if (!node || node.nodeType !== 1) return;
    if (predicate(node)) results.push(node);
    for (const child of node.childNodes) {
      walk(child);
    }
  };
  walk(root);
  return results;
};

export const findFirst = (root, predicate) => findAll(root, predicate)[0] || null;

export const getHtmlSnapshot = (node) => {
  if (!node) return "";
  if (node.nodeType === 3) return node.data;
  if (node.nodeType === 8) return "";
  if (node.nodeType === 11) {
    return node.childNodes.map(getHtmlSnapshot).join("");
  }
  const tag = node.localName;
  const attrs = [...node.attributes.entries()]
    .map(([k, v]) => (v === "" ? k : `${k}="${v}"`))
    .join(" ");
  const open = attrs ? `<${tag} ${attrs}>` : `<${tag}>`;
  if (VOID_ELEMENTS.has(tag)) return open;
  return `${open}${node.childNodes.map(getHtmlSnapshot).join("")}</${tag}>`;
};

export const setReactInputValue = (input, nextValue) => {
  const prototype =
    input instanceof MiniInputElement
      ? MiniInputElement.prototype
      : input instanceof MiniTextAreaElement
        ? MiniTextAreaElement.prototype
        : MiniSelectElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
  descriptor.set.call(input, nextValue);
  const eventType = input instanceof MiniSelectElement ? "change" : "input";
  input.dispatchEvent(new MiniEvent(eventType, { bubbles: true, cancelable: true }));
};

export const setupMiniDom = () => {
  const prevEntries = [
    ["IS_REACT_ACT_ENVIRONMENT", globalThis.IS_REACT_ACT_ENVIRONMENT],
    ["window", globalThis.window],
    ["document", globalThis.document],
    ["Node", globalThis.Node],
    ["Element", globalThis.Element],
    ["HTMLElement", globalThis.HTMLElement],
    ["HTMLInputElement", globalThis.HTMLInputElement],
    ["HTMLTextAreaElement", globalThis.HTMLTextAreaElement],
    ["HTMLSelectElement", globalThis.HTMLSelectElement],
    ["Event", globalThis.Event],
    ["MouseEvent", globalThis.MouseEvent],
    ["requestAnimationFrame", globalThis.requestAnimationFrame],
    ["cancelAnimationFrame", globalThis.cancelAnimationFrame],
  ];

  const win = new MiniEventTarget();
  const doc = new MiniDocument(win);
  win.document = doc;
  win.window = win;
  win.location = { pathname: "/", search: "", hash: "", href: "http://localhost/" };
  win.navigator = globalThis.navigator || { userAgent: "node" };
  win.Node = MiniNode;
  win.Element = MiniElement;
  win.HTMLElement = MiniHTMLElement;
  win.HTMLInputElement = MiniInputElement;
  win.HTMLTextAreaElement = MiniTextAreaElement;
  win.HTMLSelectElement = MiniSelectElement;
  win.HTMLIFrameElement = MiniIFrameElement;
  win.ShadowRoot = MiniShadowRoot;
  win.SVGElement = MiniElement;
  win.Document = MiniDocument;
  win.Event = MiniEvent;
  win.MouseEvent = MiniEvent;
  win.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0);
  win.cancelAnimationFrame = (id) => clearTimeout(id);

  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.window = win;
  globalThis.document = doc;
  globalThis.Node = MiniNode;
  globalThis.Element = MiniElement;
  globalThis.HTMLElement = MiniHTMLElement;
  globalThis.HTMLInputElement = MiniInputElement;
  globalThis.HTMLTextAreaElement = MiniTextAreaElement;
  globalThis.HTMLSelectElement = MiniSelectElement;
  globalThis.Event = MiniEvent;
  globalThis.MouseEvent = MiniEvent;
  globalThis.requestAnimationFrame = win.requestAnimationFrame;
  globalThis.cancelAnimationFrame = win.cancelAnimationFrame;

  const container = doc.createElement("div");
  doc.body.appendChild(container);

  const cleanup = () => {
    for (const [key, prev] of prevEntries) {
      if (prev === undefined) {
        delete globalThis[key];
      } else {
        globalThis[key] = prev;
      }
    }
  };

  return { window: win, document: doc, container, cleanup };
};
