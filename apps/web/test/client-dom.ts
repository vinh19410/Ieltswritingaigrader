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
  const browserGlobals = {
    window: globalThis,
    self: globalThis,
    document: new FakeDocument(),
    origin,
    location: { origin, pathname, search, hash, href: url },
    history: { state: null, replaceState: () => {} },
    localStorage: storage(),
    sessionStorage: storage(),
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    dispatchEvent: events.dispatchEvent.bind(events),
    scrollTo: () => {},
    HTMLIFrameElement: class {},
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
  readonly style = {};

  constructor(
    readonly ownerDocument: FakeDocument | null,
    readonly nodeType: number,
    readonly nodeName: string,
  ) {
    super();
  }

  get tagName() {
    return this.nodeName;
  }

  get namespaceURI() {
    return "http://www.w3.org/1999/xhtml";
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

  createElementNS(_namespace: string, name: string) {
    return new FakeNode(this, 1, name);
  }

  createTextNode(text: string) {
    const node = new FakeNode(this, 3, "#text");
    node.textContent = text;
    return node;
  }
}
