import { register } from "node:module";

/**
 * Lets `react-dom/client` mount in Node, so effects run and navigations really
 * happen. It knows only what React needs to build and remove elements: no layout,
 * no events, no queries. Call it before importing React or the router.
 */
export function installClientDom(url: string): void {
  // In Node the router picks its server build, which never follows a navigation.
  register(`data:text/javascript,${encodeURIComponent(`
    export const resolve = (specifier, context, nextResolve) => nextResolve(
      specifier,
      specifier === "@tanstack/router-core/isServer"
        ? { ...context, conditions: ["browser", "import"] }
        : context,
    );
  `)}`);

  const { origin, pathname, search, hash } = new URL(url);
  const storage = () => {
    const values = new Map<string, string>();
    return {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
      removeItem: (key: string) => void values.delete(key),
    };
  };
  const events = new EventTarget();
  const fakeDocument = new FakeDocument();
  const browserGlobals = {
    window: globalThis,
    self: globalThis,
    document: fakeDocument,
    // A closed select keeps its options in one.
    DocumentFragment: class extends FakeNode {
      constructor() {
        super(fakeDocument, 11, "#document-fragment");
      }
    },
    origin,
    location: { origin, pathname, search, hash, href: url },
    history: { state: null, replaceState: () => {} },
    localStorage: storage(),
    sessionStorage: storage(),
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    dispatchEvent: events.dispatchEvent.bind(events),
    scrollTo: () => {},
    getComputedStyle: () => ({}),
    HTMLIFrameElement: class {},
    // A dialog watches the page around it.
    MutationObserver: class { observe() {} disconnect() {} },
    NodeFilter: { SHOW_ELEMENT: 1 },
    // The checkbox and the select mirror their state through the setters of these properties.
    HTMLInputElement: class { set checked(_value: boolean) {} },
    HTMLSelectElement: class { set value(_value: string) {} },
  };
  // Node has getters of its own for some of these, so plain assignment is not enough.
  for (const [name, value] of Object.entries(browserGlobals)) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
}

class FakeNode extends EventTarget {
  parentNode: FakeNode | null = null;
  childNodes: FakeNode[] = [];
  textContent = "";
  /** React sets CSS variables, such as the widths of the sidebar, through a method. */
  readonly style = { setProperty: () => {} };
  /** React reads the options of every `<select>`. */
  readonly options: FakeNode[] = [];

  constructor(
    readonly ownerDocument: FakeDocument | null,
    readonly nodeType: number,
    readonly nodeName: string,
  ) {
    super();
  }

  get children() {
    return this.childNodes.filter((node) => node.nodeType === 1);
  }

  get tagName() {
    return this.nodeName;
  }

  get namespaceURI() {
    return "http://www.w3.org/1999/xhtml";
  }

  closest() {
    return null;
  }

  focus() {}
  getAttribute() {
    return null;
  }

  querySelectorAll() {
    return [];
  }

  contains() {
    return false;
  }

  setAttribute() {}
  removeAttribute() {}

  appendChild(child: FakeNode) {
    return this.insertBefore(child, null);
  }

  insertBefore(child: FakeNode, before: FakeNode | null) {
    child.parentNode?.removeChild(child);
    const index = before ? this.childNodes.indexOf(before) : this.childNodes.length;
    this.childNodes.splice(index, 0, child);
    child.parentNode = this;
    return child;
  }

  insertAdjacentElement(_where: string, child: FakeNode) {
    return this.appendChild(child);
  }

  removeChild(child: FakeNode) {
    this.childNodes = this.childNodes.filter((node) => node !== child);
    child.parentNode = null;
    return child;
  }
}

class FakeDocument extends FakeNode {
  readonly defaultView = null;
  readonly activeElement = null;
  readonly documentElement: FakeNode;
  readonly head: FakeNode;
  readonly body: FakeNode;

  constructor() {
    super(null, 9, "#document");
    this.documentElement = this.appendChild(this.createElement("html"));
    this.head = this.documentElement.appendChild(this.createElement("head"));
    this.body = this.documentElement.appendChild(this.createElement("body"));
  }

  createElement(name: string) {
    return new FakeNode(this, 1, name.toUpperCase());
  }

  createTreeWalker() {
    return { nextNode: () => false };
  }

  getElementById() {
    return null;
  }

  createElementNS(_namespace: string, name: string) {
    return new FakeNode(this, 1, name);
  }

  createTextNode(text: string) {
    const node = new FakeNode(this, 3, "#text");
    node.textContent = text;
    return node;
  }
}

/** The first node under `node`, itself included, that `matches`. */
export function findNode(node: Node, matches: (node: Node) => boolean): Node | undefined {
  if (matches(node)) return node;
  for (const child of node.childNodes) {
    const found = findNode(child, matches);
    if (found) return found;
  }
  return undefined;
}

export function textOf(node: Node): string {
  return `${node.textContent ?? ""}${Array.from(node.childNodes, textOf).join("")}`;
}

/** The props React last gave this element: there are no real events here, so tests call the handlers. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function propsOf(node: Node): any {
  const key = Object.keys(node).find((name) => name.startsWith("__reactProps$"));
  return key && (node as unknown as Record<string, unknown>)[key];
}
